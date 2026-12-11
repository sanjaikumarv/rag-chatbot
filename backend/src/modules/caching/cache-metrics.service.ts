import { Injectable } from '@nestjs/common';
import type {
  CacheLayerMetrics,
  CacheLayerName,
  CacheMetricsSnapshot,
} from '../../shared/interfaces/cache.interface.js';
import { RedisService } from '../../infrastructure/redis/redis.service.js';

interface MutableCounts {
  hits: number;
  misses: number;
  writes: number;
  errors: number;
}

const ALL_LAYERS: CacheLayerName[] = [
  'exact_response',
  'semantic_response',
  'embedding',
  'retrieval',
  'reranking',
  'prompt_prefix',
  'document_processing',
];

@Injectable()
export class CacheMetricsService {
  private readonly stats = new Map<CacheLayerName, MutableCounts>();

  constructor(private readonly redis: RedisService) {
    for (const layer of ALL_LAYERS) {
      this.stats.set(layer, { hits: 0, misses: 0, writes: 0, errors: 0 });
    }
  }

  recordHit(layer: CacheLayerName): void {
    const entry = this.stats.get(layer);
    if (entry) entry.hits += 1;
  }

  recordMiss(layer: CacheLayerName): void {
    const entry = this.stats.get(layer);
    if (entry) entry.misses += 1;
  }

  recordWrite(layer: CacheLayerName): void {
    const entry = this.stats.get(layer);
    if (entry) entry.writes += 1;
  }

  recordError(layer: CacheLayerName): void {
    const entry = this.stats.get(layer);
    if (entry) entry.errors += 1;
  }

  snapshot(enabled: boolean): CacheMetricsSnapshot {
    const layers: CacheLayerMetrics[] = ALL_LAYERS.map((layer) => {
      const counts = this.stats.get(layer) ?? { hits: 0, misses: 0, writes: 0, errors: 0 };
      const total = counts.hits + counts.misses;
      return {
        layer,
        ...counts,
        hitRate: total > 0 ? Number((counts.hits / total).toFixed(4)) : 0,
      };
    });
    return {
      enabled,
      redisAvailable: this.redis.isAvailable(),
      layers,
    };
  }
}
