import { describe, expect, it, vi } from 'vitest';

import { DeepSeekProvider } from '../../src/background/providers/deepseek';
import { AnthropicProvider } from '../../src/background/providers/anthropic';
import { CustomProvider } from '../../src/background/providers/custom';
import { GeminiProvider } from '../../src/background/providers/gemini';
import { GlmProvider } from '../../src/background/providers/glm';
import { GrokProvider } from '../../src/background/providers/grok';
import { KimiProvider } from '../../src/background/providers/kimi';
import { OpenAIProvider } from '../../src/background/providers/openai';
import { OpenRouterProvider } from '../../src/background/providers/openrouter';
import { QwenProvider } from '../../src/background/providers/qwen';
import { SiliconFlowProvider } from '../../src/background/providers/siliconflow';
import type {
  Provider,
  ProviderChatRequest,
  ProviderTransport,
} from '../../src/background/providers/base';
import { UuapiProvider } from '../../src/background/providers/uuapi';
import { defaultProviderSettings } from '../../src/lib/provider-settings';

function customProvider(transport: ProviderTransport): Provider {
  const settings = defaultProviderSettings();
  settings.providers.custom = {
    baseUrl: 'https://gateway.example.com/v1',
    textModel: 'account-model',
  };
  return new CustomProvider(transport, { read: async () => settings });
}

const factories = [
  {
    id: 'deepseek',
    endpoint: 'https://api.deepseek.com/chat/completions',
    model: 'deepseek-flash',
    create: (transport: ProviderTransport): Provider => new DeepSeekProvider(transport),
  },
  {
    id: 'uuapi',
    endpoint: 'https://uuapi.net/v1/chat/completions',
    model: 'vision-model-account-id',
    create: (transport: ProviderTransport): Provider => new UuapiProvider(transport),
  },
  {
    id: 'openrouter',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    model: '~openai/gpt-latest',
    create: (transport: ProviderTransport): Provider => new OpenRouterProvider(transport),
  },
  {
    id: 'openai',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-5-mini',
    create: (transport: ProviderTransport): Provider => new OpenAIProvider(transport),
  },
  {
    id: 'anthropic',
    endpoint: 'https://api.anthropic.com/v1/chat/completions',
    model: 'claude-sonnet-4-6',
    create: (transport: ProviderTransport): Provider => new AnthropicProvider(transport),
  },
  {
    id: 'gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    model: 'gemini-3.6-flash',
    create: (transport: ProviderTransport): Provider => new GeminiProvider(transport),
  },
  {
    id: 'qwen',
    endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    model: 'qwen-plus',
    create: (transport: ProviderTransport): Provider => new QwenProvider(transport),
  },
  {
    id: 'siliconflow',
    endpoint: 'https://api.siliconflow.cn/v1/chat/completions',
    model: 'Pro/zai-org/GLM-4.7',
    create: (transport: ProviderTransport): Provider => new SiliconFlowProvider(transport),
  },
  {
    id: 'glm',
    endpoint: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    model: 'glm-5.2',
    create: (transport: ProviderTransport): Provider => new GlmProvider(transport),
  },
  {
    id: 'kimi',
    endpoint: 'https://api.moonshot.cn/v1/chat/completions',
    model: 'kimi-k3',
    create: (transport: ProviderTransport): Provider => new KimiProvider(transport),
  },
  {
    id: 'grok',
    endpoint: 'https://api.x.ai/v1/chat/completions',
    model: 'grok-4.5',
    create: (transport: ProviderTransport): Provider => new GrokProvider(transport),
  },
  {
    id: 'custom',
    endpoint: 'https://gateway.example.com/v1/chat/completions',
    model: 'account-model',
    create: customProvider,
  },
] as const;

function request(id: string, model: string): ProviderChatRequest {
  return {
    requestId: id,
    model,
    messages: [{ role: 'user', content: 'hello' }],
  };
}

describe.each(factories)('$id adapter', ({ id, endpoint, model, create }) => {
  it('固定 Host/路径并组装 OpenAI ChatCompletions 请求', async () => {
    const transport: ProviderTransport = {
      request: vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              model,
              choices: [{ message: { content: '你好' } }],
              usage: { prompt_tokens: 2, completion_tokens: 3 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    };
    const provider = create(transport);
    const response = await provider.chat(request(`${id}:chat`, model));

    expect(response.content).toBe('你好');
    expect(response.usage).toEqual({ promptTokens: 2, completionTokens: 3 });
    expect(transport.request).toHaveBeenCalledOnce();
    const [providerId, url, init] = vi.mocked(transport.request).mock.calls[0]!;
    expect(providerId).toBe(id);
    expect(url).toBe(endpoint);
    expect(JSON.parse(String(init.body))).toMatchObject({
      model,
      stream: false,
      messages: [{ role: 'user', content: 'hello' }],
    });
  });

  it('解析 SSE 流式增量与 usage', async () => {
    const stream = [
      'data: {"choices":[{"delta":{"content":"你"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"好"},"finish_reason":"stop"}],"usage":{"prompt_tokens":2,"completion_tokens":2}}\n\n',
      'data: [DONE]\n\n',
    ].join('');
    const transport: ProviderTransport = {
      request: vi.fn(
        async () =>
          new Response(stream, {
            status: 200,
            headers: { 'Content-Type': 'text/event-stream' },
          }),
      ),
    };
    const provider = create(transport);
    const chunks = [];
    for await (const chunk of provider.chatStream(request(`${id}:stream`, model))) {
      chunks.push(chunk);
    }
    expect(
      chunks
        .map((chunk) => chunk.delta)
        .filter(Boolean)
        .join(''),
    ).toBe('你好');
    expect(chunks.some((chunk) => chunk.done)).toBe(true);
    expect(chunks.find((chunk) => chunk.usage)?.usage).toEqual({
      promptTokens: 2,
      completionTokens: 2,
    });
  });

  it('按 requestId 取消进行中的请求', async () => {
    let markStarted: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    const transport: ProviderTransport = {
      request: vi.fn(
        async (_providerId, _url, _init, signal) =>
          await new Promise<Response>((_resolve, reject) => {
            markStarted?.();
            signal.addEventListener(
              'abort',
              () => reject(new DOMException('aborted', 'AbortError')),
              { once: true },
            );
          }),
      ),
    };
    const provider = create(transport);
    const requestId = `${id}:abort`;
    const pending = provider.chatStream(request(requestId, model))[Symbol.asyncIterator]().next();
    await started;
    expect(provider.abort(requestId)).toBe(true);
    await expect(pending).rejects.toMatchObject({ code: 'ABORTED' });
  });
});

describe('Provider-specific behavior', () => {
  it.each(['gpt-6.1-sol', 'gpt-6.2-sol', 'gpt-6.3-astra', 'gpt-6.1-terra', 'gpt-6-luna'])(
    '%s 的探针省略采样值并使用可用的低推理档，不改普通请求的推理档',
    async (model) => {
      const transport: ProviderTransport = {
        request: vi.fn(async () => Response.json({ choices: [{ message: { content: 'OK' } }] })),
      };
      const provider = new OpenAIProvider(transport);
      await provider.chat({ ...request('probe:text:test', model), maxTokens: 16, temperature: 0 });
      await provider.chat({ ...request('analysis', model), temperature: 0.1 });
      const [probe, normal] = vi
        .mocked(transport.request)
        .mock.calls.map((call) => JSON.parse(String(call[2].body)));
      expect(probe).not.toHaveProperty('temperature');
      expect(probe).toMatchObject({
        reasoning_effort: model === 'gpt-6-luna' || model === 'gpt-6.1-terra' ? 'none' : 'low',
        max_completion_tokens: 16,
      });
      expect(normal).not.toHaveProperty('temperature');
      expect(normal).not.toHaveProperty('reasoning_effort');
    },
  );

  it('Claude 兼容层不发送采样值或 json_object，保留 JSON 提示与预算', async () => {
    const transport: ProviderTransport = {
      request: vi.fn(async () => Response.json({ choices: [{ message: { content: '{}' } }] })),
    };
    const provider = new AnthropicProvider(transport);
    await provider.chat({
      ...request('analysis', 'claude-sonnet-5'),
      temperature: 0.1,
      maxTokens: 350,
      responseFormat: { type: 'json_object' },
    });
    const body = JSON.parse(String(vi.mocked(transport.request).mock.calls[0]![2].body));
    expect(body).toMatchObject({ model: 'claude-sonnet-5', max_tokens: 350 });
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('response_format');
  });

  it('Kimi K3 系列省略固定采样参数，避免运行时温度覆盖导致请求被拒绝', async () => {
    const transport: ProviderTransport = {
      request: vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              model: 'kimi-k3.1-pro',
              choices: [{ message: { content: 'OK' }, finish_reason: 'stop' }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    };
    const provider = new KimiProvider(transport);

    await provider.chat({
      ...request('kimi:fixed-sampling', 'kimi-k3.1-pro'),
      temperature: 0.2,
    });

    const [, , init] = vi.mocked(transport.request).mock.calls[0]!;
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('reasoning_effort');
    for (const model of ['kimi-k3.1-pro', 'kimi-k3.1-pro-highspeed']) {
      await provider.chat(request('probe:text:test', model));
      const last = vi.mocked(transport.request).mock.calls.at(-1)!;
      expect(JSON.parse(String(last[2].body))).toMatchObject({ reasoning_effort: 'low' });
    }
  });

  it('OpenAI 使用当前 Chat Completions 的 max_completion_tokens 参数', async () => {
    const transport: ProviderTransport = {
      request: vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              model: 'gpt-5-mini',
              choices: [{ message: { content: 'OK' }, finish_reason: 'stop' }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    };
    const provider = new OpenAIProvider(transport);

    await provider.chat({
      ...request('openai:token-budget', 'gpt-5-mini'),
      maxTokens: 64,
    });

    const [, , init] = vi.mocked(transport.request).mock.calls[0]!;
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.max_completion_tokens).toBe(64);
    expect(body).not.toHaveProperty('max_tokens');
  });

  it('DeepSeek Flash 显式关闭默认思考模式以避免简单文本请求浪费输出预算', async () => {
    const transport: ProviderTransport = {
      request: vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              model: 'deepseek-flash',
              choices: [{ message: { content: 'OK' }, finish_reason: 'stop' }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    };
    const provider = new DeepSeekProvider(transport);

    await provider.chat(request('deepseek:non-thinking', 'deepseek-flash'));

    const [, , init] = vi.mocked(transport.request).mock.calls[0]!;
    expect(JSON.parse(String(init.body))).toMatchObject({
      thinking: { type: 'disabled' },
    });
  });

  it('DeepSeek 拒绝已停用别名，并按 OpenAI image_url 格式发送 Flash 图像输入', async () => {
    const transport: ProviderTransport = {
      request: vi.fn(),
    };
    const provider = new DeepSeekProvider(transport);
    await expect(provider.chat(request('legacy', 'deepseek-chat'))).rejects.toThrow(/已停用/);
    expect(transport.request).not.toHaveBeenCalled();

    vi.mocked(transport.request).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          model: 'deepseek-flash',
          choices: [{ message: { content: '蓝色' }, finish_reason: 'stop' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    await provider.chat({
      ...request('vision', 'deepseek-flash'),
      images: ['data:image/png;base64,AA=='],
    });
    const [, , init] = vi.mocked(transport.request).mock.calls[0]!;
    expect(JSON.parse(String(init.body))).toMatchObject({
      model: 'deepseek-flash',
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'hello' },
            { type: 'image_url', image_url: { url: 'data:image/png;base64,AA==' } },
          ],
        },
      ],
    });
  });

  it('各适配器将 HTTP 错误映射为可读类型', async () => {
    for (const factory of factories) {
      const provider = factory.create({
        request: vi.fn(
          async () =>
            new Response(JSON.stringify({ error: { message: 'invalid key' } }), {
              status: 401,
              headers: { 'Content-Type': 'application/json' },
            }),
        ),
      });
      await expect(
        provider.chat(request(`${factory.id}:error`, factory.model)),
      ).rejects.toMatchObject({ code: 'AUTH', status: 401 });

      const limited = factory.create({
        request: vi.fn(
          async () =>
            new Response(JSON.stringify({ error: { message: 'rate limited' } }), {
              status: 429,
              headers: {
                'Content-Type': 'application/json',
                'Retry-After': '12',
              },
            }),
        ),
      });
      await expect(
        limited.chat(request(`${factory.id}:limit`, factory.model)),
      ).rejects.toMatchObject({
        code: 'RATE_LIMIT',
        status: 429,
        retryAfterSeconds: 12,
      });
    }
  });
});
