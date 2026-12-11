export const EMBEDDING_PROVIDER_TOKEN = Symbol('EMBEDDING_PROVIDER_TOKEN');

export interface EmbeddingBatchResult {
  embeddings: number[][];
  model: string;
  provider: string;
  dimensions: number;
  totalTokens: number;
  estimatedCostUsd: number;
  latencyMs: number;
}

export interface EmbeddingProvider {
  readonly providerName: string;
  readonly modelName: string;
  readonly dimensions: number;
  embedText(text: string): Promise<number[]>;
  embedBatch(texts: string[]): Promise<EmbeddingBatchResult>;
}
