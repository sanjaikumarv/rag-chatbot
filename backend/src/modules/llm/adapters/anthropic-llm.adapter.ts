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

export class AnthropicLlmAdapter implements LlmProvider {
  readonly providerName = 'anthropic';
  readonly supportsPromptCaching = true;

  constructor(
    private readonly apiKey: string,
    private readonly baseUrl: string,
    private readonly defaultModel: string,
    private readonly timeoutMs: number,
  ) {}

  async generate(messages: LlmMessage[], options?: LlmGenerateOptions): Promise<LlmGenerateResult> {
    if (!this.apiKey) {
      throw new ProviderException('anthropic', 'ANTHROPIC_API_KEY is not configured');
    }
    const model = options?.model ?? this.defaultModel;
    const start = Date.now();
    const { systemBlocks, chatMessages } = this.splitMessages(messages);

    const response = await fetch(`${this.baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        system: systemBlocks,
        messages: chatMessages,
        max_tokens: options?.maxTokens ?? 1024,
        temperature: options?.temperature ?? 0.2,
      }),
      signal: options?.signal ?? AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      const err = await response.text().catch(() => '');
      throw new ProviderException('anthropic', `Messages API failed (${response.status}): ${err}`);
    }

    const payload = (await response.json()) as {
      content: Array<{ type: string; text?: string }>;
      usage?: {
        input_tokens?: number;
        output_tokens?: number;
        cache_read_input_tokens?: number;
        cache_creation_input_tokens?: number;
      };
    };

    const raw = {
      inputTokens: payload.usage?.input_tokens ?? 0,
      outputTokens: payload.usage?.output_tokens ?? 0,
      cacheReadTokens: payload.usage?.cache_read_input_tokens ?? 0,
      cacheWriteTokens: payload.usage?.cache_creation_input_tokens ?? 0,
    };

    return {
      content: payload.content.map((c) => c.text ?? '').join(''),
      provider: this.providerName,
      model,
      usage: { ...raw, estimatedCostUsd: estimateTokenCost(model, raw) },
      latencyMs: Date.now() - start,
    };
  }

  async *stream(
    messages: LlmMessage[],
    options?: LlmGenerateOptions,
  ): AsyncGenerator<LlmStreamChunk, void, unknown> {
    if (!this.apiKey) {
      throw new ProviderException('anthropic', 'ANTHROPIC_API_KEY is not configured');
    }
    const model = options?.model ?? this.defaultModel;
    const { systemBlocks, chatMessages } = this.splitMessages(messages);

    const response = await fetch(`${this.baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        system: systemBlocks,
        messages: chatMessages,
        max_tokens: options?.maxTokens ?? 1024,
        temperature: options?.temperature ?? 0.2,
        stream: true,
      }),
      signal: options?.signal ?? AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok || !response.body) {
      const err = await response.text().catch(() => '');
      throw new ProviderException('anthropic', `Streaming failed (${response.status}): ${err}`);
    }

    const counts = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
    for await (const evt of readSseJsonEvents(response.body)) {
      const parsed = JSON.parse(evt.data) as {
        type?: string;
        delta?: { text?: string };
        message?: { usage?: Record<string, number> };
        usage?: Record<string, number>;
      };
      if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
        yield { type: 'delta', delta: parsed.delta.text };
      } else if (parsed.type === 'message_start' && parsed.message?.usage) {
        counts.inputTokens = parsed.message.usage.input_tokens ?? 0;
        counts.cacheReadTokens = parsed.message.usage.cache_read_input_tokens ?? 0;
        counts.cacheWriteTokens = parsed.message.usage.cache_creation_input_tokens ?? 0;
      } else if (parsed.type === 'message_delta' && parsed.usage) {
        counts.outputTokens = parsed.usage.output_tokens ?? counts.outputTokens;
      }
    }

    const usage: LlmUsage = { ...counts, estimatedCostUsd: estimateTokenCost(model, counts) };
    yield { type: 'done', usage };
  }

  private splitMessages(messages: LlmMessage[]) {
    const systemBlocks = messages
      .filter((m) => m.role === 'system')
      .map((m) => ({
        type: 'text' as const,
        text: m.content,
        ...(m.cacheControl ? { cache_control: { type: m.cacheControl } } : {}),
      }));
    const chatMessages = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role, content: m.content }));
    return { systemBlocks, chatMessages };
  }
}
