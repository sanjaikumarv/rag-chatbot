import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import type { CacheStrategy } from '../../shared/interfaces/cache.interface.js';
import type { RerankedItem } from '../../shared/interfaces/reranker.interface.js';
import { normalizeQueryText, RedisCacheStore, sha256 } from './redis-cache.store.js';

export interface RerankingCacheKeyInput {
  tenantId: string;
  query: string;
  candidateSignatures: string[];
  rerankerProvider: string;
  rerankerModel: string;
  topN: number;
}

@Injectable()
export class RerankingCacheStrategy
  implements CacheStrategy<RerankingCacheKeyInput, RerankedItem[]>
{
  readonly layerName = 'reranking' as const;

  constructor(
    private readonly store: RedisCacheStore,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  buildKey(input: RerankingCacheKeyInput): string {
    const digest = sha256(
      JSON.stringify({
        q: normalizeQueryText(input.query),
        c: input.candidateSignatures,
        p: input.rerankerProvider,
        m: input.rerankerModel,
        n: input.topN,
      }),
    );
    return `rag:cache:rerank:${input.tenantId}:${digest}`;
  }

  get(input: RerankingCacheKeyInput, bypass = false): Promise<RerankedItem[] | null> {
    return this.store.getJson(this.layerName, this.buildKey(input), bypass);
  }

  set(input: RerankingCacheKeyInput, value: RerankedItem[], ttlSeconds?: number): Promise<void> {
    const ttl = ttlSeconds ?? this.configService.get('RERANKING_CACHE_TTL_SEC', { infer: true });
    return this.store.setJson(this.layerName, this.buildKey(input), value, ttl);
  }
}
