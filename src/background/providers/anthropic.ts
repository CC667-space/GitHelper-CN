import type { ProviderChatRequest, ProviderTransport } from './base';
import { OpenAICompatibleProvider, ProviderError } from './base';

export class AnthropicProvider extends OpenAICompatibleProvider {
  readonly id = 'anthropic' as const;
  readonly label = 'Anthropic';
  readonly apiHost = 'https://api.anthropic.com';
  protected readonly chatEndpoint = 'https://api.anthropic.com/v1/chat/completions';
  protected readonly modelsEndpoint = 'https://api.anthropic.com/v1/models';

  constructor(transport: ProviderTransport) {
    super(transport, {
      imageInputFormat: 'openai_image_url',
      toolCallStreamingFormat: 'openai_delta',
      errorResponseFormat: 'openai',
    });
  }

  protected override buildRequestBody(request: ProviderChatRequest, stream: boolean) {
    const body = super.buildRequestBody(request, stream);
    // Claude 兼容层只接受严格 json_schema；本项目的 JSON 提示仍由本地 schema 校验。
    if (request.requestId.startsWith('probe:') && request.responseFormat) {
      throw new ProviderError('MODEL_UNAVAILABLE', 'Claude 兼容接口不支持 json_object 探针');
    }
    delete body.temperature;
    delete body.response_format;
    return body;
  }
}
