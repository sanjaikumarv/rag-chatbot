import { ProviderException } from '../../../common/exceptions/app.exception.js';
import type {
  LlmGenerateOptions,
  LlmGenerateResult,
  LlmMessage,
  LlmProvider,
  LlmStreamChunk,
  LlmUsage,
} from '../../../shared/interfaces/llm.interface.js';
import { estimateTokenCost, readSseJsonEvents } from './sse-stream.helper.js';

export class OpenAiLlmAdapter implements LlmProvider {
  readonly providerName = 'openai';
  readonly supportsPromptCaching = true;

  constructor(
    private readonly apiKey: string,
    private readonly baseUrl: string,
    private readonly defaultModel: string,
    private readonly timeoutMs: number,
  ) {}

  async generate(messages: LlmMessage[], options?: LlmGenerateOptions): Promise<LlmGenerateResult> {
    if (!this.apiKey) throw new ProviderException('openai', 'OPENAI_API_KEY is not configured');
    const model = options?.model ?? this.defaultModel;
    const start = Date.now();

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        temperature: options?.temperature ?? 0.2,
        max_tokens: options?.maxTokens ?? 1024,
        ...(options?.promptCacheKey ? { prompt_cache_key: options.promptCacheKey } : {}),
      }),
      signal: options?.signal ?? AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      const err = await response.text().catch(() => '');
      throw new ProviderException('openai', `Chat API failed (${response.status}): ${err}`);
    }

    const payload = (await response.json()) as {
      choices: Array<{ message?: { content?: string } }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        prompt_tokens_details?: { cached_tokens?: number };
      };
    };

    const rawUsage = {
      inputTokens: payload.usage?.prompt_tokens ?? 0,
      outputTokens: payload.usage?.completion_tokens ?? 0,
      cacheReadTokens: payload.usage?.prompt_tokens_details?.cached_tokens ?? 0,
      cacheWriteTokens: 0,
    };

    return {
      content: payload.choices[0]?.message?.content ?? '',
      provider: this.providerName,
      model,
      usage: { ...rawUsage, estimatedCostUsd: estimateTokenCost(model, rawUsage) },
      latencyMs: Date.now() - start,
    };
  }

  async *stream(
    messages: LlmMessage[],
    options?: LlmGenerateOptions,
  ): AsyncGenerator<LlmStreamChunk, void, unknown> {
    if (!this.apiKey) throw new ProviderException('openai', 'OPENAI_API_KEY is not configured');
    const model = options?.model ?? this.defaultModel;

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        temperature: options?.temperature ?? 0.2,
        max_tokens: options?.maxTokens ?? 1024,
        stream: true,
        stream_options: { include_usage: true },
        ...(options?.promptCacheKey ? { prompt_cache_key: options.promptCacheKey } : {}),
      }),
      signal: options?.signal ?? AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok || !response.body) {
      const err = await response.text().catch(() => '');
      throw new ProviderException('openai', `Streaming failed (${response.status}): ${err}`);
    }

    let finalUsage: LlmUsage = {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      estimatedCostUsd: 0,
    };

    for await (const evt of readSseJsonEvents(response.body)) {
      if (evt.data === '[DONE]') break;
      const parsed = JSON.parse(evt.data) as {
        choices?: Array<{ delta?: { content?: string } }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          prompt_tokens_details?: { cached_tokens?: number };
        };
      };
      const delta = parsed.choices?.[0]?.delta?.content;
      if (delta) {
        yield { type: 'delta', delta };
      }
      if (parsed.usage) {
        const raw = {
          inputTokens: parsed.usage.prompt_tokens ?? 0,
          outputTokens: parsed.usage.completion_tokens ?? 0,
          cacheReadTokens: parsed.usage.prompt_tokens_details?.cached_tokens ?? 0,
          cacheWriteTokens: 0,
        };
        finalUsage = { ...raw, estimatedCostUsd: estimateTokenCost(model, raw) };
      }
    }

    yield { type: 'done', usage: finalUsage };
  }
}
