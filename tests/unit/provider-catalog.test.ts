import { describe, expect, it } from 'vitest';

import {
  PROVIDER_CATALOG,
  PROVIDER_CATALOG_VERIFIED_AT,
  providerCatalogEntry,
} from '../../src/lib/provider-catalog';

describe('Provider catalog', () => {
  it('暴露十家常用内置服务、一个受限 custom，并把 UUAPI 标记为 legacy', () => {
    expect(PROVIDER_CATALOG_VERIFIED_AT).toBe('2026-12-12');
    expect(PROVIDER_CATALOG.map((provider) => provider.id)).toEqual([
      'deepseek',
      'openrouter',
      'openai',
      'anthropic',
      'gemini',
      'qwen',
      'siliconflow',
      'glm',
      'kimi',
      'grok',
      'custom',
      'uuapi',
    ]);

    expect(providerCatalogEntry('openai')).toMatchObject({
      label: 'OpenAI',
      settingsLabel: 'ChatGPT（OpenAI API）',
      apiHost: 'https://api.openai.com',
      apiPath: '/v1/chat/completions',
      hostPermission: 'optional',
      defaultTextModel: 'gpt-6.1-sol',
      defaultVisionModel: 'gpt-6.1-sol',
      intermediary: false,
      modelSuggestions: {
        text: [
          'gpt-6.3-astra',
          'gpt-6.2-sol',
          'gpt-6.1-terra',
          'gpt-6-astra',
          'gpt-6.1-sol',
          'gpt-6-luna',
        ],
        vision: [
          'gpt-6.3-astra',
          'gpt-6.2-sol',
          'gpt-6.1-terra',
          'gpt-6-astra',
          'gpt-6.1-sol',
          'gpt-6-luna',
        ],
      },
    });

    expect(providerCatalogEntry('anthropic')).toMatchObject({
      settingsLabel: 'Claude（Anthropic API）',
      apiHost: 'https://api.anthropic.com',
      apiPath: '/v1/chat/completions',
      defaultTextModel: 'claude-sonnet-5',
      defaultVisionModel: 'claude-sonnet-5',
      modelSuggestions: {
        text: [
          'claude-sonnet-5-5',
          'claude-haiku-5-5',
          'claude-opus-5-5',
          'claude-fable-5-2',
          'claude-sonnet-5',
          'claude-fable-5',
          'claude-haiku-4-5-20251001',
        ],
        vision: [
          'claude-sonnet-5-5',
          'claude-haiku-5-5',
          'claude-opus-5-5',
          'claude-fable-5-2',
          'claude-sonnet-5',
          'claude-fable-5',
          'claude-haiku-4-5-20251001',
        ],
      },
      hostPermission: 'optional',
    });
    expect(providerCatalogEntry('gemini')).toMatchObject({
      apiHost: 'https://generativelanguage.googleapis.com',
      apiPath: '/v1beta/openai/chat/completions',
      defaultTextModel: 'gemini-3.8-flash',
      defaultVisionModel: 'gemini-3.8-flash',
      modelSuggestions: {
        text: [
          'gemini-4-hydrogen',
          'gemini-4-neon',
          'gemini-4-carbon',
          'gemini-3.8-flash',
          'gemini-3.5-flash-lite',
        ],
        vision: [
          'gemini-4-hydrogen',
          'gemini-4-neon',
          'gemini-4-carbon',
          'gemini-3.8-flash',
          'gemini-3.5-flash-lite',
        ],
      },
    });
    expect(providerCatalogEntry('qwen')).toMatchObject({
      apiHost: 'https://dashscope.aliyuncs.com',
      apiPath: '/compatible-mode/v1/chat/completions',
      defaultTextModel: 'qwen3.8-flash',
      defaultVisionModel: 'qwen3.8-flash',
      modelSuggestions: {
        text: ['qwen4-max', 'qwen4-35b-a3b', 'qwen3.8-max', 'qwen3.8-flash', 'qwen3.7-plus'],
        vision: [
          'qwen4-max',
          'qwen4-35b-a3b',
          'qwen3.8-max',
          'qwen3.8-flash',
          'qwen3.7-plus',
          'qwen3.8-omni-flash',
        ],
      },
    });
    expect(providerCatalogEntry('siliconflow')).toMatchObject({
      apiHost: 'https://api.siliconflow.cn',
      apiPath: '/v1/chat/completions',
      defaultTextModel: 'zai-org/GLM-5.3-Flash',
      defaultVisionModel: 'zai-org/GLM-5.3-Flash',
      modelSuggestions: {
        text: ['zai-org/GLM-5.3-Flash', 'zai-org/GLM-5.3', 'moonshotai/Kimi-K2.7-Code'],
        vision: ['zai-org/GLM-5.3-Flash', 'Qwen/Qwen3.8-27B', 'Qwen/Qwen3.6-27B'],
      },
    });

    expect(providerCatalogEntry('deepseek')).toMatchObject({
      supportsVisionSelection: true,
      defaultTextModel: 'deepseek-flash',
      defaultVisionModel: 'deepseek-flash',
      modelSuggestions: {
        text: ['deepseek-flash', 'deepseek-v4-pro'],
        vision: ['deepseek-flash'],
      },
    });
    expect(providerCatalogEntry('glm')).toMatchObject({
      apiHost: 'https://open.bigmodel.cn',
      apiPath: '/api/paas/v4/chat/completions',
      hostPermission: 'optional',
      visibility: 'common',
      defaultTextModel: 'glm-5.3-flash',
      defaultVisionModel: 'glm-5.3-flash',
      modelSuggestions: {
        text: ['glm-5.4', 'glm-5.3', 'glm-5.3-flash', 'glm-4.7-flash'],
        vision: ['glm-5.4', 'glm-5.3-flash', 'glm-5v-turbo', 'glm-4.6v-flash'],
      },
    });
    expect(providerCatalogEntry('kimi')).toMatchObject({
      apiHost: 'https://api.moonshot.cn',
      defaultTextModel: 'kimi-k3.1-pro',
      defaultVisionModel: 'kimi-k3.1-pro',
      modelSuggestions: {
        text: ['kimi-k3.1-pro', 'kimi-k3.1-pro-highspeed', 'kimi-k3'],
        vision: ['kimi-k3.1-pro', 'kimi-k3.1-pro-highspeed', 'kimi-k3'],
      },
    });
    expect(providerCatalogEntry('openrouter')).toMatchObject({
      defaultTextModel: '~openai/gpt-sol-latest',
      defaultVisionModel: 'openrouter/free',
      modelSuggestions: {
        text: ['openrouter/auto', 'openrouter/free', '~openai/gpt-sol-latest'],
        vision: ['openrouter/free', '~openai/gpt-sol-latest', '~google/gemini-flash-latest'],
      },
    });
    expect(providerCatalogEntry('grok').apiHost).toBe('https://api.x.ai');
    expect(providerCatalogEntry('grok')).toMatchObject({
      defaultTextModel: 'grok-4.7',
      defaultVisionModel: 'grok-4.7',
    });
    expect(providerCatalogEntry('grok').modelSuggestions).toEqual({
      text: ['grok-4.7', 'grok-4.6', 'grok-4.3'],
      vision: ['grok-4.7', 'grok-4.6', 'grok-4.3'],
    });
    expect(providerCatalogEntry('custom')).toMatchObject({
      apiHost: '',
      apiPath: '',
      hostPermission: 'dynamic',
      visibility: 'common',
    });
    expect(providerCatalogEntry('uuapi').visibility).toBe('legacy');
  });
});
