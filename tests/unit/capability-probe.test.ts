import { describe, expect, it } from 'vitest';

import { runCapabilityProbe } from '../../src/background/capability-probe';
import { OpenAIProvider } from '../../src/background/providers/openai';
import { AnthropicProvider } from '../../src/background/providers/anthropic';
import {
  ProviderError,
  type Provider,
  type ProviderChatRequest,
  type ProviderStreamChunk,
} from '../../src/background/providers/base';
import type { ProviderCapabilities } from '../../src/lib/types';

class ProbeProvider implements Provider {
  readonly id = 'uuapi' as const;
  readonly label = 'UUAPI Mock';
  readonly apiHost = 'https://uuapi.net';
  readonly capabilities: ProviderCapabilities = {
    supportsStreaming: false,
    supportsVision: false,
    supportsToolCalls: false,
    supportsStructuredOutput: false,
    supportsUsage: false,
    supportsAbort: false,
    imageInputFormat: 'openai_image_url',
    toolCallStreamingFormat: 'none',
    errorResponseFormat: 'custom',
  };
  private abortReject?: (error: Error) => void;
  private abortRequestId?: string;

  async chat(request: ProviderChatRequest) {
    if (request.model === 'git-helper-intentionally-invalid-model') {
      throw new ProviderError('MODEL_UNAVAILABLE', 'invalid model', 404);
    }
    if (request.responseFormat) {
      return { content: '{"ok":true}' };
    }
    if (request.tools) {
      return {
        content: '',
        toolCalls: [{ name: 'echo', args: { text: 'ok' } }],
      };
    }
    return {
      content: request.images?.length ? 'red' : 'OK',
      usage: { promptTokens: 1, completionTokens: 1 },
    };
  }

  async *chatStream(request: ProviderChatRequest): AsyncIterable<ProviderStreamChunk> {
    const content = request.messages[0]?.content;
    if (typeof content === 'string' && content.includes('缓慢')) {
      this.abortRequestId = request.requestId;
      await new Promise<never>((_resolve, reject) => {
        this.abortReject = reject;
      });
    }
    yield { delta: 'OK' };
    yield { done: true };
  }

  abort(requestId: string): boolean {
    if (requestId !== this.abortRequestId || !this.abortReject) {
      return false;
    }
    this.abortReject(new ProviderError('ABORTED', 'cancelled'));
    return true;
  }

  async listModels() {
    return [
      {
        id: 'vision-model',
        inputModalities: ['text', 'image'],
        supportedParameters: ['tools', 'structured_outputs'],
      },
    ];
  }
}

class ModelAwareProbeProvider extends ProbeProvider {
  override async chat(request: ProviderChatRequest) {
    if (request.images?.length && request.model !== 'vision-model') {
      throw new ProviderError('MODEL_UNAVAILABLE', 'configured model does not accept images', 400);
    }
    return await super.chat(request);
  }

  override async listModels() {
    return [
      {
        id: 'text-model',
        inputModalities: ['text'],
        supportedParameters: ['tools'],
      },
      {
        id: 'vision-model',
        inputModalities: ['text', 'image'],
        supportedParameters: ['tools'],
      },
    ];
  }
}

class VisionFallbackProbeProvider extends ProbeProvider {
  override async chat(request: ProviderChatRequest) {
    if (request.images?.length && request.model === '~openai/gpt-latest') {
      return { content: '' };
    }
    if (request.images?.length && request.model === 'openrouter/free') {
      return { content: 'red' };
    }
    return await super.chat(request);
  }

  override async listModels() {
    return [
      {
        id: '~openai/gpt-latest',
        inputModalities: ['text', 'image'],
        supportedParameters: ['tools'],
      },
      {
        id: 'openrouter/free',
        inputModalities: ['text', 'image'],
        supportedParameters: ['tools'],
      },
    ];
  }
}

describe('Capability probe', () => {
  it('显式指定备用路线时，不把 /models 返回的其他付费候选当作备用', async () => {
    const attempted: string[] = [];
    class SelectedOnly extends ModelAwareProbeProvider {
      override async chat(request: ProviderChatRequest) {
        if (request.images?.length) {
          attempted.push(request.model);
          return { content: '红色' };
        }
        return super.chat(request);
      }
    }
    const report = await runCapabilityProbe(new SelectedOnly(), {
      textModel: 'text-model',
      visionModel: 'text-model',
      fallbackVisionModel: 'configured-vision',
      sampleImageDataUrl: 'data:image/png;base64,AA==',
    });
    expect(attempted).toEqual(['configured-vision']);
    expect(report.selectedModels.visionModel).toBe('configured-vision');
  });

  it('流式拒答、非 echo 工具调用不能通过探针', async () => {
    class WrongReply extends ProbeProvider {
      override async chat(request: ProviderChatRequest) {
        return request.tools
          ? { content: '', toolCalls: [{ name: 'other', args: { text: 'ok' } }] }
          : super.chat(request);
      }
      override async *chatStream() {
        yield { delta: '无法回答', done: true };
      }
    }
    const { summary } = await runCapabilityProbe(new WrongReply(), { textModel: 'text' });
    expect(summary.streaming).toBe(false);
    expect(summary.toolCalls).toBe(false);
  });

  it('没有指定视觉模型时不因 /models 有图片候选而发送图片', async () => {
    const report = await runCapabilityProbe(new ProbeProvider(), {
      textModel: 'text-model',
      sampleImageDataUrl: 'data:image/png;base64,AA==',
    });
    expect(report.selectedModels.visionModel).toBeUndefined();
    expect(report.summary.vision).toBe(false);
  });

  it('推理预算截断不能标为通过或被当作 Key 失效，不发送不支持的工具请求', async () => {
    const sent: Record<string, unknown>[] = [];
    const provider = new OpenAIProvider({
      async request(_id, _url, init) {
        if (!init.body) return Response.json({ data: [] });
        sent.push(JSON.parse(String(init.body)));
        return Response.json({
          choices: [{ finish_reason: 'length', message: { content: 'OK' } }],
        });
      },
    });
    const { summary } = await runCapabilityProbe(provider, { textModel: 'gpt-6.2-sol' });
    expect(summary.text).toBe(false);
    expect(summary.failureReason).toContain('截断');
    expect(sent.some((body) => body.tools)).toBe(false);
  });

  it('Claude 按提示返回 JSON 不等于已验证原生 JSON 模式', async () => {
    const provider = new AnthropicProvider({
      async request(_id, _url, init) {
        if (!init.body) return Response.json({ data: [] });
        const content = String(init.body).includes('返回') ? '{"ok":true}' : 'OK';
        return Response.json({ choices: [{ message: { content } }] });
      },
    });
    const { summary } = await runCapabilityProbe(provider, { textModel: 'claude-sonnet-5-5' });
    expect(summary.text).toBe(true);
    expect(summary.structuredOutput).toBe(false);
  });

  it('非空拒答不能作为 OK，分段 OK 可以通过流式校验', async () => {
    class Refusal extends ProbeProvider {
      override async chat() {
        return { content: '无法完成请求' };
      }
      override async *chatStream(request: ProviderChatRequest) {
        if (request.requestId.startsWith('probe:abort:')) {
          yield* super.chatStream(request);
          return;
        }
        yield { delta: 'O' };
        yield { delta: 'K。' };
        yield { done: true };
      }
    }
    const { summary } = await runCapabilityProbe(new Refusal(), { textModel: 'text' });
    expect(summary.text).toBe(false);
    expect(summary.failureReason).toContain('OK');
    expect(summary.streaming).toBe(true);
  });

  it.each(['蓝色', '我无法查看图片', '不是红色', 'red or blue', ''])(
    '红色样图不能因错误回答或拒答而通过：%s',
    async (answer) => {
      class WrongAnswer extends ProbeProvider {
        override async chat(request: ProviderChatRequest) {
          return request.images?.length ? { content: answer } : super.chat(request);
        }
      }
      const report = await runCapabilityProbe(new WrongAnswer(), {
        textModel: 'text-model',
        visionModel: 'vision-model',
        sampleImageDataUrl: 'data:image/png;base64,AA==',
      });
      expect(report.summary.text).toBe(true);
      expect(report.summary.vision).toBe(false);
      expect(report.summary.visionFailureReason).toBeTruthy();
    },
  );

  it('只把实际通过的能力写入带时间戳报告', async () => {
    const report = await runCapabilityProbe(new ProbeProvider(), {
      textModel: 'text-model',
      visionModel: 'vision-model',
      sampleImageDataUrl: 'data:image/png;base64,AA==',
      now: () => new Date('2026-07-24T00:00:00.000Z'),
    });
    expect(report.summary).toMatchObject({
      providerId: 'uuapi',
      text: true,
      streaming: true,
      abort: true,
      vision: true,
      toolCalls: true,
      structuredOutput: true,
      usage: true,
      errorFormat: true,
      rateLimitFormat: false,
      probedAt: '2026-07-24T00:00:00.000Z',
    });
    expect(report.capabilities.probedAt).toBe('2026-07-24T00:00:00.000Z');
    expect(report.checks.rateLimitFormat?.detail).toMatch(/未触发真实限流/);
  });

  it('配置模型不支持图像时改用模型列表中已声明 image 输入的型号', async () => {
    const report = await runCapabilityProbe(new ModelAwareProbeProvider(), {
      textModel: 'text-model',
      visionModel: 'text-model',
      sampleImageDataUrl: 'data:image/png;base64,AA==',
    });

    expect(report.summary.text).toBe(true);
    expect(report.summary.vision).toBe(true);
    expect(report.checks.vision?.detail).toContain('vision-model');
  });

  it('首选视觉模型返回空内容时使用明确备用模型重试', async () => {
    const report = await runCapabilityProbe(new VisionFallbackProbeProvider(), {
      textModel: '~openai/gpt-latest',
      visionModel: '~openai/gpt-latest',
      fallbackVisionModel: 'openrouter/free',
      sampleImageDataUrl: 'data:image/png;base64,AA==',
    });

    expect(report.summary.text).toBe(true);
    expect(report.summary.vision).toBe(true);
    expect(report.selectedModels.visionModel).toBe('openrouter/free');
    expect(report.checks.vision?.detail).toContain('备用模型');
  });
});
