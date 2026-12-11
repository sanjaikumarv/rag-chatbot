import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import { RedisCacheStore, sha256 } from './redis-cache.store.js';

export interface EmbeddingCacheKeyParams {
  provider: string;
  model: string;
  dimensions: number;
  preprocessingVersion?: string;
}

@Injectable()
export class EmbeddingCacheStrategy {
  readonly layerName = 'embedding' as const;

  constructor(
    private readonly store: RedisCacheStore,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  buildKey(text: string, params: EmbeddingCacheKeyParams): string {
    const normalized = text.trim().replace(/\s+/g, ' ');
    const prep = params.preprocessingVersion ?? 'v1';
    const digest = sha256(
      `${params.provider}:${params.model}:${params.dimensions}:${prep}:${normalized}`,
    );
    return `rag:cache:emb:${params.model}:${params.dimensions}:${digest}`;
  }

  get(text: string, params: EmbeddingCacheKeyParams, bypass = false): Promise<number[] | null> {
    return this.store.getJson<number[]>(this.layerName, this.buildKey(text, params), bypass);
  }

  set(text: string, params: EmbeddingCacheKeyParams, vector: number[]): Promise<void> {
    const ttl = this.configService.get('EMBEDDING_CACHE_TTL_SEC', { infer: true });
    return this.store.setJson(this.layerName, this.buildKey(text, params), vector, ttl);
  }

  getBatch(
    texts: string[],
    params: EmbeddingCacheKeyParams,
    bypass = false,
  ): Promise<(number[] | null)[]> {
    const keys = texts.map((t) => this.buildKey(t, params));
    return this.store.mgetJson<number[]>(this.layerName, keys, bypass);
  }

  async setBatch(
    entries: Array<{ text: string; vector: number[] }>,
    params: EmbeddingCacheKeyParams,
  ): Promise<void> {
    const ttl = this.configService.get('EMBEDDING_CACHE_TTL_SEC', { infer: true });
    await Promise.all(
      entries.map((entry) =>
        this.store.setJson(this.layerName, this.buildKey(entry.text, params), entry.vector, ttl),
      ),
    );
  }
}
