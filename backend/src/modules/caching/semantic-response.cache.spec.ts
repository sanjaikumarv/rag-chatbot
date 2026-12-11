import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import type { QdrantService } from '../../infrastructure/qdrant/qdrant.service.js';
import { CacheMetricsService } from './cache-metrics.service.js';
import { SemanticResponseCacheStrategy } from './semantic-response.cache.js';

describe('SemanticResponseCacheStrategy', () => {
  const config = {
    get: (key: string) =>
      ({ CACHE_ENABLED: true, SEMANTIC_CACHE_THRESHOLD: 0.9, SEMANTIC_CACHE_TTL_SEC: 3600 })[key],
  } as unknown as ConfigService<AppEnv, true>;

  it('returns hit when similarity matches and entry is unexpired', async () => {
    const queryMock = vi.fn().mockResolvedValue({
      points: [
        {
          id: 'p1',
          score: 0.95,
          payload: {
            originalQuery: 'What is leave policy?',
            answer: '20 days per year [Source 1]',
            citations: [],
            modelVersion: 'gpt-4o-mini',
            provider: 'openai',
            expiresAt: new Date(Date.now() + 60_000).toISOString(),
          },
        },
      ],
    });
    const qdrant = {
      semanticCacheCollection: 'rag_semantic_cache',
      getClient: () => ({ query: queryMock }),
    } as unknown as QdrantService;

    const strategy = new SemanticResponseCacheStrategy(
      qdrant,
      config,
      new CacheMetricsService({ isAvailable: () => true } as never),
    );

    const hit = await strategy.lookup({
      tenantId: 't1',
      permissionScopeHash: 's1',
      corpusVersion: 3,
      modelVersion: 'gpt-4o-mini',
      promptVersion: 'v1',
      queryEmbedding: [0.1, 0.2],
    });

    expect(hit?.answer).toContain('20 days');
    expect(queryMock).toHaveBeenCalledTimes(1);
  });

  it('rejects expired semantic cache entries', async () => {
    const qdrant = {
      semanticCacheCollection: 'rag_semantic_cache',
      getClient: () => ({
        query: vi.fn().mockResolvedValue({
          points: [
            {
              id: 'p1',
              score: 0.99,
              payload: {
                answer: 'stale',
                expiresAt: new Date(Date.now() - 10_000).toISOString(),
              },
            },
          ],
        }),
      }),
    } as unknown as QdrantService;

    const strategy = new SemanticResponseCacheStrategy(
      qdrant,
      config,
      new CacheMetricsService({ isAvailable: () => true } as never),
    );

    const hit = await strategy.lookup({
      tenantId: 't1',
      permissionScopeHash: 's1',
      corpusVersion: 3,
      modelVersion: 'gpt-4o-mini',
      promptVersion: 'v1',
      queryEmbedding: [0.1, 0.2],
    });

    expect(hit).toBeNull();
  });
});
