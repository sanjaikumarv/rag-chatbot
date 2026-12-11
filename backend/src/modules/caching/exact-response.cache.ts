import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import type { CacheStrategy } from '../../shared/interfaces/cache.interface.js';
import { normalizeQueryText, RedisCacheStore, sha256 } from './redis-cache.store.js';

export interface CachedCitation {
  documentId: string;
  documentTitle: string;
  chunkId: string;
  score: number;
  snippet: string;
  rank: number;
}

export interface ExactResponseCacheKeyInput {
  tenantId: string;
  permissionScopeHash: string;
  corpusVersion: number;
  model: string;
  promptVersion: string;
  conversationContextHash: string;
  query: string;
}

export interface ExactResponseCacheValue {
  answer: string;
  citations: CachedCitation[];
  model: string;
  provider: string;
  createdAt: string;
}

@Injectable()
export class ExactResponseCacheStrategy
  implements CacheStrategy<ExactResponseCacheKeyInput, ExactResponseCacheValue>
{
  readonly layerName = 'exact_response' as const;

  constructor(
    private readonly store: RedisCacheStore,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  buildKey(input: ExactResponseCacheKeyInput): string {
    const normalized = normalizeQueryText(input.query);
    const digest = sha256(
      JSON.stringify({
        p: input.permissionScopeHash,
        c: input.corpusVersion,
        m: input.model,
        pv: input.promptVersion,
        ctx: input.conversationContextHash,
        q: normalized,
      }),
    );
    return `rag:cache:exact:${input.tenantId}:v${input.corpusVersion}:${digest}`;
  }

  get(input: ExactResponseCacheKeyInput, bypass = false): Promise<ExactResponseCacheValue | null> {
    return this.store.getJson(this.layerName, this.buildKey(input), bypass);
  }

  set(
    input: ExactResponseCacheKeyInput,
    value: ExactResponseCacheValue,
    ttlSeconds?: number,
  ): Promise<void> {
    const ttl = ttlSeconds ?? this.configService.get('EXACT_CACHE_TTL_SEC', { infer: true });
    return this.store.setJson(this.layerName, this.buildKey(input), value, ttl);
  }
}
