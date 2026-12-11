import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import { CacheMetricsService } from './cache-metrics.service.js';
import { EmbeddingCacheStrategy } from './embedding.cache.js';
import { ExactResponseCacheStrategy } from './exact-response.cache.js';
import { RerankingCacheStrategy } from './reranking.cache.js';
import { RetrievalCacheStrategy } from './retrieval.cache.js';
import type { RedisCacheStore } from './redis-cache.store.js';

function createMockConfig() {
  const values: Record<string, unknown> = {
    CACHE_ENABLED: true,
    EXACT_CACHE_TTL_SEC: 3600,
    EMBEDDING_CACHE_TTL_SEC: 86400,
    RETRIEVAL_CACHE_TTL_SEC: 1800,
    RERANKING_CACHE_TTL_SEC: 1800,
  };
  return { get: (key: string) => values[key] } as unknown as ConfigService<AppEnv, true>;
}

describe('Cache Strategies', () => {
  it('isolates exact-match keys by tenant, permission scope, and corpus version', () => {
    const store = { getJson: vi.fn(), setJson: vi.fn() } as unknown as RedisCacheStore;
    const strategy = new ExactResponseCacheStrategy(store, createMockConfig());

    const base = {
      tenantId: 'tenant-a',
      permissionScopeHash: 'scope-1',
      corpusVersion: 1,
      model: 'gpt-4o-mini',
      promptVersion: 'v1',
      conversationContextHash: 'ctx-0',
      query: '  What is the   Leave Policy? ',
    };

    const sameNormalized = strategy.buildKey({ ...base, query: 'what is the leave policy?' });
    const diffTenant = strategy.buildKey({ ...base, tenantId: 'tenant-b' });
    const diffCorpus = strategy.buildKey({ ...base, corpusVersion: 2 });
    const diffScope = strategy.buildKey({ ...base, permissionScopeHash: 'scope-2' });

    expect(strategy.buildKey(base)).toBe(sameNormalized);
    expect(diffTenant).not.toBe(sameNormalized);
    expect(diffCorpus).not.toBe(sameNormalized);
    expect(diffScope).not.toBe(sameNormalized);
  });

  it('builds deterministic embedding, retrieval, and reranking keys', () => {
    const store = { getJson: vi.fn(), setJson: vi.fn(), mgetJson: vi.fn() } as unknown as RedisCacheStore;
    const cfg = createMockConfig();

    const emb = new EmbeddingCacheStrategy(store, cfg);
    const ret = new RetrievalCacheStrategy(store, cfg);
    const rerank = new RerankingCacheStrategy(store, cfg);

    expect(
      emb.buildKey('Hello   world', { provider: 'openai', model: 'm1', dimensions: 1536 }),
    ).toBe(emb.buildKey('Hello world', { provider: 'openai', model: 'm1', dimensions: 1536 }));

    expect(
      ret.buildKey({
        tenantId: 't1',
        permissionScopeHash: 's1',
        corpusVersion: 1,
        query: 'leave',
        topK: 8,
        similarityThreshold: 0.4,
        documentIds: ['b', 'a'],
      }),
    ).toBe(
      ret.buildKey({
        tenantId: 't1',
        permissionScopeHash: 's1',
        corpusVersion: 1,
        query: 'LEAVE',
        topK: 8,
        similarityThreshold: 0.4,
        documentIds: ['a', 'b'],
      }),
    );

    expect(
      rerank.buildKey({
        tenantId: 't1',
        query: 'leave',
        candidateSignatures: ['c1:h1', 'c2:h2'],
        rerankerProvider: 'hybrid-rrf',
        rerankerModel: 'v1',
        topN: 5,
      }),
    ).toContain('rag:cache:rerank:t1:');
  });

  it('computes cache hit rates in CacheMetricsService', () => {
    const metrics = new CacheMetricsService({ isAvailable: () => true } as never);
    metrics.recordHit('exact_response');
    metrics.recordHit('exact_response');
    metrics.recordMiss('exact_response');
    const snapshot = metrics.snapshot(true);
    const exact = snapshot.layers.find((l) => l.layer === 'exact_response');
    expect(exact?.hits).toBe(2);
    expect(exact?.misses).toBe(1);
    expect(exact?.hitRate).toBeCloseTo(0.6667, 3);
  });
});
