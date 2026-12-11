import type { QdrantService } from '../../infrastructure/qdrant/qdrant.service.js';
import type { RetrievalCacheStrategy } from '../caching/retrieval.cache.js';
import type { DocumentChunksRepository } from '../documents/infrastructure/repositories/document-chunks.repository.js';
import { HybridRrfRerankerAdapter } from '../reranking/adapters/hybrid-rrf-reranker.adapter.js';
import { RetrievalService } from './retrieval.service.js';

describe('Retrieval & Reranking', () => {
  it('filters cached retrieval results against active non-deleted DB chunks', async () => {
    const retrievalCache = {
      get: vi.fn().mockResolvedValue([
        {
          chunkId: 'chunk-active',
          documentId: 'doc-1',
          documentTitle: 'Policy',
          versionId: 'v1',
          content: 'Active content',
          contentHash: 'h1',
          score: 0.9,
          metadata: {},
        },
        {
          chunkId: 'chunk-deleted',
          documentId: 'doc-2',
          documentTitle: 'Deleted',
          versionId: 'v1',
          content: 'Deleted content',
          contentHash: 'h2',
          score: 0.85,
          metadata: {},
        },
      ]),
      set: vi.fn(),
    } as unknown as RetrievalCacheStrategy;

    const chunksRepo = {
      findActiveChunksByIds: vi.fn().mockResolvedValue([{ id: 'chunk-active' }]),
    } as unknown as DocumentChunksRepository;

    const service = new RetrievalService({} as QdrantService, chunksRepo, retrievalCache);
    const result = await service.retrieve({
      tenantId: 'tenant-1',
      permissionScopeHash: 'scope-1',
      corpusVersion: 1,
      query: 'policy',
      queryEmbedding: [0.1, 0.2],
      topK: 5,
      similarityThreshold: 0.3,
    });

    expect(result.cacheHit).toBe(true);
    expect(result.chunks).toHaveLength(1);
    expect(result.chunks[0].chunkId).toBe('chunk-active');
  });

  it('reranks candidates combining vector score and lexical overlap', async () => {
    const reranker = new HybridRrfRerankerAdapter();
    const res = await reranker.rerank(
      'annual leave policy',
      [
        {
          chunkId: 'c1',
          documentId: 'd1',
          content: 'Unrelated office snack schedule',
          contentHash: 'h1',
          vectorScore: 0.72,
        },
        {
          chunkId: 'c2',
          documentId: 'd1',
          content: 'Our annual leave policy grants 22 paid vacation days.',
          contentHash: 'h2',
          vectorScore: 0.7,
        },
      ],
      2,
    );

    expect(res.items[0].chunkId).toBe('c2');
    expect(res.items[0].rank).toBe(1);
  });
});
