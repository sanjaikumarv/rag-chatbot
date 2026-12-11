import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import type { CacheStrategy } from '../../shared/interfaces/cache.interface.js';
import { normalizeQueryText, RedisCacheStore, sha256 } from './redis-cache.store.js';

export interface RetrievalCacheKeyInput {
  tenantId: string;
  permissionScopeHash: string;
  corpusVersion: number;
  query: string;
  topK: number;
  similarityThreshold: number;
  documentIds?: string[];
}

export interface CachedRetrievedChunk {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  versionId: string;
  content: string;
  contentHash: string;
  score: number;
  metadata: Record<string, unknown>;
}

@Injectable()
export class RetrievalCacheStrategy
  implements CacheStrategy<RetrievalCacheKeyInput, CachedRetrievedChunk[]>
{
  readonly layerName = 'retrieval' as const;

  constructor(
    private readonly store: RedisCacheStore,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  buildKey(input: RetrievalCacheKeyInput): string {
    const docScope = input.documentIds?.slice().sort().join(',') ?? '*';
    const digest = sha256(
      JSON.stringify({
        p: input.permissionScopeHash,
        c: input.corpusVersion,
        q: normalizeQueryText(input.query),
        k: input.topK,
        s: input.similarityThreshold,
        d: docScope,
      }),
    );
    return `rag:cache:ret:${input.tenantId}:v${input.corpusVersion}:${digest}`;
  }

  get(input: RetrievalCacheKeyInput, bypass = false): Promise<CachedRetrievedChunk[] | null> {
    return this.store.getJson(this.layerName, this.buildKey(input), bypass);
  }

  set(
    input: RetrievalCacheKeyInput,
    value: CachedRetrievedChunk[],
    ttlSeconds?: number,
  ): Promise<void> {
    const ttl = ttlSeconds ?? this.configService.get('RETRIEVAL_CACHE_TTL_SEC', { infer: true });
    return this.store.setJson(this.layerName, this.buildKey(input), value, ttl);
  }
}
