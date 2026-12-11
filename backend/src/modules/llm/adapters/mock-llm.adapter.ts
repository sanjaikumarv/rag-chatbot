import type {
  LlmGenerateOptions,
  LlmGenerateResult,
  LlmMessage,
  LlmProvider,
  LlmStreamChunk,
} from '../../../shared/interfaces/llm.interface.js';

export class MockLlmAdapter implements LlmProvider {
  readonly providerName = 'mock';
  readonly supportsPromptCaching = false;

  async generate(messages: LlmMessage[], options?: LlmGenerateOptions): Promise<LlmGenerateResult> {
    const start = Date.now();
    const lastUser = messages.filter((m) => m.role === 'user').at(-1)?.content ?? '';
    const hasNoDocs = lastUser.includes('<no_relevant_documents_found />');
    const content = hasNoDocs
      ? 'I could not find relevant information in your uploaded workspace documents to answer this question.'
      : `Based on the retrieved documents [Source 1], here is the grounded answer to your question.`;

    const inputTokens = Math.ceil(messages.reduce((a, m) => a + m.content.length, 0) / 4);
    const outputTokens = Math.ceil(content.length / 4);

    return {
      content,
      provider: this.providerName,
      model: options?.model ?? 'mock-rag-v1',
      usage: {
        inputTokens,
        outputTokens,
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
    const result = await this.generate(messages, options);
    const words = result.content.split(' ');
    for (let i = 0; i < words.length; i++) {
      yield { type: 'delta', delta: i === 0 ? words[i] : ` ${words[i]}` };
    }
    yield { type: 'done', usage: result.usage };
  }
}
