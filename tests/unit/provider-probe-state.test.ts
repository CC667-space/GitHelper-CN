import { afterEach, describe, expect, it, vi } from 'vitest';

import { ProviderRuntime } from '../../src/background/provider-runtime';
import { DeepSeekProvider } from '../../src/background/providers/deepseek';

const PROBE_KEY = 'provider:probes:v1';
const SETTINGS_KEY = 'provider:settings:v1';
const CREDENTIAL_KEY = 'credential:provider:deepseek';

function successfulSummary() {
  return {
    providerId: 'deepseek' as const,
    text: true,
    streaming: true,
    abort: true,
    vision: false,
    toolCalls: false,
    structuredOutput: true,
    usage: true,
    errorFormat: true,
    rateLimitFormat: true,
    probedAt: '2026-08-29T00:00:00.000Z',
  };
}

function probeStorage(revision: string, textModel = 'deepseek-v4-flash') {
  return {
    schemaVersion: 2,
    results: {
      deepseek: {
        summary: successfulSummary(),
        binding: {
          credentialRevision: revision,
          textModel,
        },
      },
    },
  };
}

function stubStorage() {
  const values: Record<string, unknown> = {
    [CREDENTIAL_KEY]: {
      providerId: 'deepseek',
      apiKey: 'deepseek-test-key',
      revision: 'revision-1',
    },
    [SETTINGS_KEY]: {
      schemaVersion: 2,
      providers: {
        deepseek: { textModel: 'deepseek-v4-flash' },
      },
    },
    [PROBE_KEY]: probeStorage('revision-1'),
  };
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: vi.fn(async (key: string) => (key in values ? { [key]: values[key] } : {})),
        set: vi.fn(async (items: Record<string, unknown>) => {
          Object.assign(values, items);
        }),
      },
    },
  });
  return values;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ProviderRuntime probe binding', () => {
  it('探针过程中 Key 修订号变化时不把结果绑定到新的 Key', async () => {
    const values = stubStorage();
    const provider = new DeepSeekProvider({
      async request(_id, _url, init) {
        if (!init.body) return Response.json({ data: [] });
        values[CREDENTIAL_KEY] = { ...(values[CREDENTIAL_KEY] as object), revision: 'revision-2' };
        return Response.json({ choices: [{ message: { content: 'OK' } }] });
      },
    });
    const runtime = new ProviderRuntime(new Map([['deepseek', provider]]));
    expect(await runtime.runConfiguredProbes('deepseek')).toEqual([]);
    const view = (await new ProviderRuntime().views()).find(({ id }) => id === 'deepseek');
    expect(view?.availability).toBe('pending_probe');
  });

  it('空文本模型不自动写入服务商返回的第一个型号', async () => {
    const values = stubStorage();
    const settings = { schemaVersion: 2, providers: { deepseek: { textModel: '' } } };
    values[SETTINGS_KEY] = settings;
    const request = vi.fn(async () => Response.json({ data: [{ id: 'another-model' }] }));
    const runtime = new ProviderRuntime(new Map([['deepseek', new DeepSeekProvider({ request })]]));
    await runtime.runConfiguredProbes('deepseek');
    expect(request).not.toHaveBeenCalled();
    expect(values[SETTINGS_KEY]).toEqual(settings);
  });

  it('旧探针保留已绑定的文本结果，但视觉需要重新识别样图', async () => {
    const values = stubStorage();
    const models = { textModel: 'deepseek-flash', visionModel: 'deepseek-flash' };
    values[SETTINGS_KEY] = { schemaVersion: 2, providers: { deepseek: models } };
    values[PROBE_KEY] = {
      schemaVersion: 2,
      results: {
        deepseek: {
          binding: { credentialRevision: 'revision-1', ...models },
          summary: { ...successfulSummary(), vision: true },
        },
      },
    };
    const view = (await new ProviderRuntime().views()).find(({ id }) => id === 'deepseek');
    expect(view?.availability).toBe('available');
    expect(view?.capabilities.supportsVision).toBe(false);
    expect(view?.visionFailureReason).toContain('重新');
  });

  it.each(['deepseek-flash', 'other-model'])(
    '只恢复实际答对的已选模型，不写回备用型号：%s',
    async (visionModel) => {
      const values = stubStorage();
      const settings = {
        schemaVersion: 2,
        providers: { deepseek: { textModel: 'deepseek-flash', visionModel } },
      };
      values[SETTINGS_KEY] = structuredClone(settings);
      const provider = new DeepSeekProvider({
        async request(_id, _url, init) {
          if (!init.body) return Response.json({ data: [] });
          const body = String(init.body);
          const content = body.includes('image_url')
            ? body.includes('other-model')
              ? '蓝色'
              : '红色。'
            : 'OK';
          return Response.json({ choices: [{ message: { content } }] });
        },
      });
      const runtime = new ProviderRuntime(new Map([['deepseek', provider]]));
      const [report] = await runtime.runConfiguredProbes('deepseek');
      const passed = visionModel === 'deepseek-flash';
      expect(report?.summary.vision).toBe(passed);
      expect(report?.checks.vision?.passed).toBe(passed);
      expect(values[SETTINGS_KEY]).toEqual(settings);
      const view = (await new ProviderRuntime().views()).find(({ id }) => id === 'deepseek');
      expect(view?.availability).toBe('available');
      expect(view?.capabilities.supportsVision).toBe(passed);
      if (!passed) expect(view?.visionFailureReason).toContain('备用');
    },
  );

  it('只恢复与当前 Key 修订号及模型完全匹配的探针', async () => {
    const values = stubStorage();
    const matching = new ProviderRuntime();
    await expect(matching.views()).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'deepseek', availability: 'available' }),
      ]),
    );

    values[CREDENTIAL_KEY] = {
      providerId: 'deepseek',
      apiKey: 'different-deepseek-key',
      revision: 'revision-2',
    };
    const changedKey = new ProviderRuntime();
    await expect(changedKey.views()).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'deepseek', availability: 'pending_probe' }),
      ]),
    );

    values[CREDENTIAL_KEY] = {
      providerId: 'deepseek',
      apiKey: 'deepseek-test-key',
      revision: 'revision-1',
    };
    values[SETTINGS_KEY] = {
      schemaVersion: 2,
      providers: { deepseek: { textModel: 'deepseek-v4-pro' } },
    };
    const changedModel = new ProviderRuntime();
    await expect(changedModel.views()).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'deepseek', availability: 'pending_probe' }),
      ]),
    );
  });

  it('主动失效会同时清除内存状态与已保存记录', async () => {
    const values = stubStorage();
    const runtime = new ProviderRuntime();
    await runtime.views();

    await runtime.invalidateProbeState('deepseek');

    await expect(runtime.views()).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'deepseek', availability: 'pending_probe' }),
      ]),
    );
    expect(values[PROBE_KEY]).toEqual({ schemaVersion: 2, results: {} });
  });
});
