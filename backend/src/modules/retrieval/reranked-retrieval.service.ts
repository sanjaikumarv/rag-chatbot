import { Injectable } from '@nestjs/common';
import type { RerankedItem } from '../../shared/interfaces/reranker.interface.js';
import { UsageTrackerService } from '../analytics/usage-tracker.service.js';
import type { CachedRetrievedChunk } from '../caching/retrieval.cache.js';
import { RerankingCacheStrategy } from '../caching/reranking.cache.js';
import { RerankerProviderFactory } from '../reranking/reranker-provider.factory.js';

@Injectable()
export class RerankedRetrievalService {
  constructor(
    private readonly rerankerFactory: RerankerProviderFactory,
    private readonly rerankingCache: RerankingCacheStrategy,
    private readonly usageTracker: UsageTrackerService,
  ) {}

  async rerank(params: {
    tenantId: string;
    userId: string;
    query: string;
    candidates: CachedRetrievedChunk[];
    rerankerProvider: string;
    topN: number;
    bypassCache?: boolean;
  }): Promise<{ chunks: CachedRetrievedChunk[]; cacheHit: boolean }> {
    if (params.candidates.length === 0) {
      return { chunks: [], cacheHit: false };
    }

    const reranker = this.rerankerFactory.create(params.rerankerProvider);
    const signatures = params.candidates.map((c) => `${c.chunkId}:${c.contentHash}`);
    const cacheKey = {
      tenantId: params.tenantId,
      query: params.query,
      candidateSignatures: signatures,
      rerankerProvider: reranker.providerName,
      rerankerModel: reranker.modelName,
      topN: params.topN,
    };

    const cached = await this.rerankingCache.get(cacheKey, params.bypassCache);
    if (cached) {
      return {
        chunks: this.applyScores(params.candidates, cached),
        cacheHit: true,
      };
    }

    const result = await reranker.rerank(
      params.query,
      params.candidates.map((c) => ({
        chunkId: c.chunkId,
        documentId: c.documentId,
        content: c.content,
        contentHash: c.contentHash,
        vectorScore: c.score,
        metadata: c.metadata,
      })),
      params.topN,
    );

    await this.rerankingCache.set(cacheKey, result.items);
    await this.usageTracker.record({
      tenantId: params.tenantId,
      userId: params.userId,
      operation: 'rerank',
      provider: result.provider,
      model: result.model,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
      latencyMs: result.latencyMs,
      cacheHit: false,
    });

    return {
      chunks: this.applyScores(params.candidates, result.items),
      cacheHit: false,
    };
  }

  private applyScores(
    candidates: CachedRetrievedChunk[],
    ranked: RerankedItem[],
  ): CachedRetrievedChunk[] {
    const byId = new Map(candidates.map((c) => [c.chunkId, c]));
    const ordered: CachedRetrievedChunk[] = [];
    for (const item of ranked) {
      const match = byId.get(item.chunkId);
      if (match) {
        ordered.push({ ...match, score: item.score });
      }
    }
    return ordered;
  }
}
