export const RERANKER_PROVIDER_TOKEN = Symbol('RERANKER_PROVIDER_TOKEN');

export interface RerankCandidate {
  chunkId: string;
  documentId: string;
  content: string;
  contentHash: string;
  vectorScore: number;
  metadata?: Record<string, unknown>;
}

export interface RerankedItem {
  chunkId: string;
  score: number;
  rank: number;
}

export interface RerankResult {
  items: RerankedItem[];
  provider: string;
  model: string;
  latencyMs: number;
}

export interface RerankerProvider {
  readonly providerName: string;
  readonly modelName: string;
  rerank(query: string, candidates: RerankCandidate[], topN: number): Promise<RerankResult>;
}
