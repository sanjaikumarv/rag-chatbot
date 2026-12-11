import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type { AppEnv } from '../../config/env.schema.js';
import { QdrantService } from '../../infrastructure/qdrant/qdrant.service.js';
import { CacheMetricsService } from './cache-metrics.service.js';
import type { CachedCitation } from './exact-response.cache.js';

export interface SemanticCacheLookupInput {
  tenantId: string;
  permissionScopeHash: string;
  corpusVersion: number;
  modelVersion: string;
  promptVersion: string;
  queryEmbedding: number[];
  threshold?: number;
  bypass?: boolean;
}

export interface SemanticCacheStoreInput extends SemanticCacheLookupInput {
  originalQuery: string;
  answer: string;
  citations: CachedCitation[];
  provider: string;
  ttlSeconds?: number;
}

export interface SemanticCacheHit {
  pointId: string;
  score: number;
  originalQuery: string;
  answer: string;
  citations: CachedCitation[];
  modelVersion: string;
  provider: string;
}

@Injectable()
export class SemanticResponseCacheStrategy {
  readonly layerName = 'semantic_response' as const;

  constructor(
    private readonly qdrant: QdrantService,
    private readonly configService: ConfigService<AppEnv, true>,
    private readonly metrics: CacheMetricsService,
  ) {}

  async lookup(input: SemanticCacheLookupInput): Promise<SemanticCacheHit | null> {
    const enabled = this.configService.get('CACHE_ENABLED', { infer: true });
    if (!enabled || input.bypass) {
      this.metrics.recordMiss(this.layerName);
      return null;
    }

    const threshold =
      input.threshold ?? this.configService.get('SEMANTIC_CACHE_THRESHOLD', { infer: true });

    try {
      const response = await this.qdrant.getClient().query(this.qdrant.semanticCacheCollection, {
        query: input.queryEmbedding,
        limit: 1,
        score_threshold: threshold,
        with_payload: true,
        filter: {
          must: [
            { key: 'tenantId', match: { value: input.tenantId } },
            { key: 'permissionScopeHash', match: { value: input.permissionScopeHash } },
            { key: 'corpusVersion', match: { value: String(input.corpusVersion) } },
            { key: 'modelVersion', match: { value: input.modelVersion } },
            { key: 'promptVersion', match: { value: input.promptVersion } },
          ],
        },
      });

      const match = response.points[0];
      if (!match || !match.payload) {
        this.metrics.recordMiss(this.layerName);
        return null;
      }

      const payload = match.payload as Record<string, unknown>;
      const expiresAt = typeof payload.expiresAt === 'string' ? Date.parse(payload.expiresAt) : 0;
      if (expiresAt <= Date.now()) {
        this.metrics.recordMiss(this.layerName);
        return null;
      }

      this.metrics.recordHit(this.layerName);
      return {
        pointId: String(match.id),
        score: match.score,
        originalQuery: typeof payload.originalQuery === 'string' ? payload.originalQuery : '',
        answer: typeof payload.answer === 'string' ? payload.answer : '',
        citations: Array.isArray(payload.citations) ? (payload.citations as CachedCitation[]) : [],
        modelVersion: typeof payload.modelVersion === 'string' ? payload.modelVersion : '',
        provider: typeof payload.provider === 'string' ? payload.provider : '',
      };
    } catch {
      this.metrics.recordError(this.layerName);
      return null;
    }
  }

  async store(input: SemanticCacheStoreInput): Promise<void> {
    if (!this.configService.get('CACHE_ENABLED', { infer: true })) {
      return;
    }
    const ttl =
      input.ttlSeconds ?? this.configService.get('SEMANTIC_CACHE_TTL_SEC', { infer: true });
    const expiresAt = new Date(Date.now() + ttl * 1000).toISOString();

    try {
      await this.qdrant.getClient().upsert(this.qdrant.semanticCacheCollection, {
        wait: false,
        points: [
          {
            id: randomUUID(),
            vector: input.queryEmbedding,
            payload: {
              tenantId: input.tenantId,
              permissionScopeHash: input.permissionScopeHash,
              corpusVersion: String(input.corpusVersion),
              modelVersion: input.modelVersion,
              promptVersion: input.promptVersion,
              originalQuery: input.originalQuery,
              answer: input.answer,
              citations: input.citations,
              provider: input.provider,
              expiresAt,
              createdAt: new Date().toISOString(),
            },
          },
        ],
      });
      this.metrics.recordWrite(this.layerName);
    } catch {
      this.metrics.recordError(this.layerName);
    }
  }

  async invalidateTenant(tenantId: string): Promise<void> {
    try {
      await this.qdrant.getClient().delete(this.qdrant.semanticCacheCollection, {
        wait: false,
        filter: { must: [{ key: 'tenantId', match: { value: tenantId } }] },
      });
    } catch {
      this.metrics.recordError(this.layerName);
    }
  }
}
