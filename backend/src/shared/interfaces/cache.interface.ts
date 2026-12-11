export type CacheLayerName =
  | 'exact_response'
  | 'semantic_response'
  | 'embedding'
  | 'retrieval'
  | 'reranking'
  | 'prompt_prefix'
  | 'document_processing';

export interface CacheLayerMetrics {
  layer: CacheLayerName;
  hits: number;
  misses: number;
  writes: number;
  errors: number;
  hitRate: number;
}

export interface CacheMetricsSnapshot {
  enabled: boolean;
  redisAvailable: boolean;
  layers: CacheLayerMetrics[];
}

export interface CacheStrategy<TKeyInput, TValue> {
  readonly layerName: CacheLayerName;
  buildKey(input: TKeyInput): string;
  get(input: TKeyInput, bypass?: boolean): Promise<TValue | null>;
  set(input: TKeyInput, value: TValue, ttlSeconds?: number): Promise<void>;
}
