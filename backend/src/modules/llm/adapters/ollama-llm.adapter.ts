import { ProviderException } from '../../../common/exceptions/app.exception.js';
import type {
  LlmGenerateOptions,
  LlmGenerateResult,
  LlmMessage,
  LlmProvider,
  LlmStreamChunk,
} from '../../../shared/interfaces/llm.interface.js';

export class OllamaLlmAdapter implements LlmProvider {
  readonly providerName = 'ollama';
  readonly supportsPromptCaching = false;

  constructor(
    private readonly baseUrl: string,
    private readonly defaultModel: string,
    private readonly timeoutMs: number,
  ) {}

  async generate(messages: LlmMessage[], options?: LlmGenerateOptions): Promise<LlmGenerateResult> {
    const model = options?.model ?? this.defaultModel;
    const start = Date.now();
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        stream: false,
      }),
      signal: options?.signal ?? AbortSignal.timeout(this.timeoutMs),
    });

    if (!res.ok) {
      throw new ProviderException('ollama', `Ollama chat failed (${res.status})`);
    }
    const data = (await res.json()) as {
      message?: { content?: string };
      prompt_eval_count?: number;
      eval_count?: number;
    };
    return {
      content: data.message?.content ?? '',
      provider: this.providerName,
      model,
      usage: {
        inputTokens: data.prompt_eval_count ?? 0,
        outputTokens: data.eval_count ?? 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        estimatedCostUsd: 0,
      },
      latencyMs: Date.now() - start,
    };
  }

  async *stream(
    messages: LlmMessage[],
    options?: LlmGenerateOptions,
  ): AsyncGenerator<LlmStreamChunk, void, unknown> {
    const model = options?.model ?? this.defaultModel;
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        stream: true,
      }),
      signal: options?.signal ?? AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok || !res.body) {
      throw new ProviderException('ollama', `Ollama stream failed (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx = buffer.indexOf('\n');
        while (idx !== -1) {
          const line = buffer.slice(0, idx).trim();
          buffer = buffer.slice(idx + 1);
          if (line) {
            const parsed = JSON.parse(line) as {
              message?: { content?: string };
              done?: boolean;
              prompt_eval_count?: number;
              eval_count?: number;
            };
            if (parsed.message?.content) {
              yield { type: 'delta', delta: parsed.message.content };
            }
            if (parsed.done) {
              yield {
                type: 'done',
                usage: {
                  inputTokens: parsed.prompt_eval_count ?? 0,
                  outputTokens: parsed.eval_count ?? 0,
                  cacheReadTokens: 0,
                  cacheWriteTokens: 0,
                  estimatedCostUsd: 0,
                },
              };
            }
          }
          idx = buffer.indexOf('\n');
        }
      }
    } finally {
      reader.releaseLock();
    }
  }
}
