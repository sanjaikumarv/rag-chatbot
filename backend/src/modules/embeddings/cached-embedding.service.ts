import { Injectable } from '@nestjs/common';
import { UsageTrackerService } from '../analytics/usage-tracker.service.js';
import { EmbeddingCacheStrategy } from '../caching/embedding.cache.js';
import { EmbeddingProviderFactory } from './embedding-provider.factory.js';

export interface EmbedBatchWithCacheOptions {
  tenantId: string;
  userId?: string;
  provider?: string;
  model?: string;
  batchSize?: number;
  bypassCache?: boolean;
}

@Injectable()
export class CachedEmbeddingService {
  constructor(
    private readonly factory: EmbeddingProviderFactory,
    private readonly cache: EmbeddingCacheStrategy,
    private readonly usageTracker: UsageTrackerService,
  ) {}

  async embedQuery(
    query: string,
    opts: EmbedBatchWithCacheOptions,
  ): Promise<{ vector: number[]; cacheHit: boolean; provider: string; model: string }> {
    const adapter = this.factory.create(opts.provider, opts.model);
    const cacheParams = {
      provider: adapter.providerName,
      model: adapter.modelName,
      dimensions: adapter.dimensions,
    };

    const cached = await this.cache.get(query, cacheParams, opts.bypassCache);
    if (cached) {
      await this.usageTracker.record({
        tenantId: opts.tenantId,
        userId: opts.userId,
        operation: 'embedding',
        provider: adapter.providerName,
        model: adapter.modelName,
        inputTokens: 0,
        outputTokens: 0,
        estimatedCostUsd: 0,
        latencyMs: 1,
        cacheHit: true,
        cacheLayer: 'embedding',
      });
      return {
        vector: cached,
        cacheHit: true,
        provider: adapter.providerName,
        model: adapter.modelName,
      };
    }

    const res = await adapter.embedBatch([query]);
    const vector = res.embeddings[0];
    await this.cache.set(query, cacheParams, vector);
    await this.usageTracker.record({
      tenantId: opts.tenantId,
      userId: opts.userId,
      operation: 'embedding',
      provider: adapter.providerName,
      model: adapter.modelName,
      inputTokens: res.totalTokens,
      outputTokens: 0,
      estimatedCostUsd: res.estimatedCostUsd,
      latencyMs: res.latencyMs,
      cacheHit: false,
    });

    return {
      vector,
      cacheHit: false,
      provider: adapter.providerName,
      model: adapter.modelName,
    };
  }

  async embedDocumentsBatch(
    texts: string[],
    opts: EmbedBatchWithCacheOptions,
  ): Promise<{ vectors: number[][]; cacheHits: number }> {
    if (texts.length === 0) return { vectors: [], cacheHits: 0 };

    const adapter = this.factory.create(opts.provider, opts.model);
    const cacheParams = {
      provider: adapter.providerName,
      model: adapter.modelName,
      dimensions: adapter.dimensions,
    };

    const cachedResults = await this.cache.getBatch(texts, cacheParams, opts.bypassCache);
    const vectors = Array.from<number[]>({ length: texts.length });
    const missingIndices: number[] = [];
    const missingTexts: string[] = [];

    cachedResults.forEach((vec, idx) => {
      if (vec) {
        vectors[idx] = vec;
      } else {
        missingIndices.push(idx);
        missingTexts.push(texts[idx]);
      }
    });

    const batchSize = Math.max(1, opts.batchSize ?? 32);
    for (let i = 0; i < missingTexts.length; i += batchSize) {
      const sliceTexts = missingTexts.slice(i, i + batchSize);
      const sliceIndices = missingIndices.slice(i, i + batchSize);
      const res = await adapter.embedBatch(sliceTexts);

      await this.cache.setBatch(
        sliceTexts.map((text, pos) => ({ text, vector: res.embeddings[pos] })),
        cacheParams,
      );

      sliceIndices.forEach((origIdx, pos) => {
        vectors[origIdx] = res.embeddings[pos];
      });

      await this.usageTracker.record({
        tenantId: opts.tenantId,
        userId: opts.userId,
        operation: 'embedding',
        provider: adapter.providerName,
        model: adapter.modelName,
        inputTokens: res.totalTokens,
        outputTokens: 0,
        estimatedCostUsd: res.estimatedCostUsd,
        latencyMs: res.latencyMs,
        cacheHit: false,
      });
    }

    return { vectors, cacheHits: texts.length - missingTexts.length };
  }
}
