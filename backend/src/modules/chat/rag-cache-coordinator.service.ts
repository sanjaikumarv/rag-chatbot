import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthenticatedUser } from '../../common/types/auth-context.js';
import type { AppEnv } from '../../config/env.schema.js';
import { UsageTrackerService } from '../analytics/usage-tracker.service.js';
import {
  ExactResponseCacheStrategy,
  type CachedCitation,
  type ExactResponseCacheKeyInput,
  type ExactResponseCacheValue,
} from '../caching/exact-response.cache.js';
import { normalizeQueryText, sha256 } from '../caching/redis-cache.store.js';
import { SemanticResponseCacheStrategy } from '../caching/semantic-response.cache.js';
import { CachedEmbeddingService } from '../embeddings/cached-embedding.service.js';
import type { TenantSettingsRecord } from '../tenants/tenants.repository.js';

export interface RagCacheContext {
  permissionScopeHash: string;
  corpusVersion: number;
  promptVersion: string;
  conversationContextHash: string;
  exactKey: ExactResponseCacheKeyInput;
}

@Injectable()
export class RagCacheCoordinator {
  constructor(
    private readonly exactCache: ExactResponseCacheStrategy,
    private readonly semanticCache: SemanticResponseCacheStrategy,
    private readonly embeddingService: CachedEmbeddingService,
    private readonly usageTracker: UsageTrackerService,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  buildContext(params: {
    user: AuthenticatedUser;
    settings: TenantSettingsRecord;
    corpusVersion: number;
    question: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    documentIds?: string[];
  }): RagCacheContext {
    const promptVersion = this.configService.get('PROMPT_VERSION', { infer: true });
    const permissionScopeHash = sha256(
      JSON.stringify({
        tenantId: params.user.tenantId,
        role: params.user.role,
        documentIds: params.documentIds?.slice().sort() ?? [],
      }),
    );
    const conversationContextHash = sha256(
      JSON.stringify(params.history.slice(-4).map((m) => `${m.role}:${m.content}`)),
    );

    return {
      permissionScopeHash,
      corpusVersion: params.corpusVersion,
      promptVersion,
      conversationContextHash,
      exactKey: {
        tenantId: params.user.tenantId,
        permissionScopeHash,
        corpusVersion: params.corpusVersion,
        model: params.settings.llm_model,
        promptVersion,
        conversationContextHash,
        query: params.question,
      },
    };
  }

  async checkExact(
    ctx: RagCacheContext,
    user: AuthenticatedUser,
    bypass: boolean,
  ): Promise<ExactResponseCacheValue | null> {
    const hit = await this.exactCache.get(ctx.exactKey, bypass);
    if (!hit) return null;
    await this.usageTracker.record({
      tenantId: user.tenantId,
      userId: user.userId,
      operation: 'llm',
      provider: hit.provider,
      model: hit.model,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
      latencyMs: 2,
      cacheHit: true,
      cacheLayer: 'exact_response',
    });
    return hit;
  }

  async resolveQueryEmbeddingAndSemanticCache(params: {
    user: AuthenticatedUser;
    settings: TenantSettingsRecord;
    ctx: RagCacheContext;
    question: string;
    hasHistory: boolean;
    bypass: boolean;
  }): Promise<{
    queryEmbedding: number[];
    semanticHit: ExactResponseCacheValue | null;
  }> {
    const normalized = normalizeQueryText(params.question);
    const emb = await this.embeddingService.embedQuery(normalized, {
      tenantId: params.user.tenantId,
      userId: params.user.userId,
      provider: params.settings.embedding_provider,
      model: params.settings.embedding_model,
      bypassCache: params.bypass,
    });

    if (params.hasHistory || params.bypass || !params.settings.cache_enabled) {
      return { queryEmbedding: emb.vector, semanticHit: null };
    }

    const hit = await this.semanticCache.lookup({
      tenantId: params.user.tenantId,
      permissionScopeHash: params.ctx.permissionScopeHash,
      corpusVersion: params.ctx.corpusVersion,
      modelVersion: params.settings.llm_model,
      promptVersion: params.ctx.promptVersion,
      queryEmbedding: emb.vector,
      threshold: params.settings.semantic_cache_threshold,
      bypass: params.bypass,
    });

    if (!hit) {
      return { queryEmbedding: emb.vector, semanticHit: null };
    }

    await this.usageTracker.record({
      tenantId: params.user.tenantId,
      userId: params.user.userId,
      operation: 'llm',
      provider: hit.provider,
      model: hit.modelVersion,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
      latencyMs: 12,
      cacheHit: true,
      cacheLayer: 'semantic_response',
    });

    return {
      queryEmbedding: emb.vector,
      semanticHit: {
        answer: hit.answer,
        citations: hit.citations,
        model: hit.modelVersion,
        provider: hit.provider,
        createdAt: new Date().toISOString(),
      },
    };
  }

  async storeEligibleResponses(params: {
    user: AuthenticatedUser;
    settings: TenantSettingsRecord;
    ctx: RagCacheContext;
    question: string;
    queryEmbedding: number[];
    answer: string;
    citations: CachedCitation[];
    provider: string;
    hasHistory: boolean;
  }): Promise<void> {
    if (!params.settings.cache_enabled || params.citations.length === 0) {
      return;
    }

    await this.exactCache.set(
      params.ctx.exactKey,
      {
        answer: params.answer,
        citations: params.citations,
        model: params.settings.llm_model,
        provider: params.provider,
        createdAt: new Date().toISOString(),
      },
      params.settings.exact_cache_ttl_sec,
    );

    if (!params.hasHistory) {
      await this.semanticCache.store({
        tenantId: params.user.tenantId,
        permissionScopeHash: params.ctx.permissionScopeHash,
        corpusVersion: params.ctx.corpusVersion,
        modelVersion: params.settings.llm_model,
        promptVersion: params.ctx.promptVersion,
        queryEmbedding: params.queryEmbedding,
        originalQuery: params.question,
        answer: params.answer,
        citations: params.citations,
        provider: params.provider,
        ttlSeconds: params.settings.semantic_cache_ttl_sec,
      });
    }
  }
}
