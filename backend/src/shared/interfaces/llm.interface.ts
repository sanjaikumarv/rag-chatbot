export const LLM_PROVIDER_TOKEN = Symbol('LLM_PROVIDER_TOKEN');

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  cacheControl?: 'ephemeral';
}

export interface LlmUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  estimatedCostUsd: number;
}

export interface LlmGenerateOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  promptCacheKey?: string;
  signal?: AbortSignal;
}

export interface LlmGenerateResult {
  content: string;
  provider: string;
  model: string;
  usage: LlmUsage;
  latencyMs: number;
}

export interface LlmStreamChunk {
  type: 'delta' | 'done';
  delta?: string;
  usage?: LlmUsage;
}

export interface LlmProvider {
  readonly providerName: string;
  readonly supportsPromptCaching: boolean;
  generate(messages: LlmMessage[], options?: LlmGenerateOptions): Promise<LlmGenerateResult>;
  stream(
    messages: LlmMessage[],
    options?: LlmGenerateOptions,
  ): AsyncGenerator<LlmStreamChunk, void, unknown>;
}
