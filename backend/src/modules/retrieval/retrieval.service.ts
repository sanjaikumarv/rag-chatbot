import { Injectable } from '@nestjs/common';
import { QdrantService } from '../../infrastructure/qdrant/qdrant.service.js';
import {
  RetrievalCacheStrategy,
  type CachedRetrievedChunk,
} from '../caching/retrieval.cache.js';
import { DocumentChunksRepository } from '../documents/infrastructure/repositories/document-chunks.repository.js';

export interface RetrieveChunksInput {
  tenantId: string;
  permissionScopeHash: string;
  corpusVersion: number;
  query: string;
  queryEmbedding: number[];
  topK: number;
  similarityThreshold: number;
  documentIds?: string[];
  bypassCache?: boolean;
}

@Injectable()
export class RetrievalService {
  constructor(
    private readonly qdrant: QdrantService,
    private readonly chunksRepo: DocumentChunksRepository,
    private readonly retrievalCache: RetrievalCacheStrategy,
  ) {}

  async retrieve(input: RetrieveChunksInput): Promise<{
    chunks: CachedRetrievedChunk[];
    cacheHit: boolean;
  }> {
    const cacheKeyInput = {
      tenantId: input.tenantId,
      permissionScopeHash: input.permissionScopeHash,
      corpusVersion: input.corpusVersion,
      query: input.query,
      topK: input.topK,
      similarityThreshold: input.similarityThreshold,
      documentIds: input.documentIds,
    };

    const cached = await this.retrievalCache.get(cacheKeyInput, input.bypassCache);
    if (cached) {
      const activeIds = new Set(
        (
          await this.chunksRepo.findActiveChunksByIds(
            input.tenantId,
            cached.map((c) => c.chunkId),
          )
        ).map((c) => c.id),
      );
      const verified = cached.filter((c) => activeIds.has(c.chunkId));
      if (verified.length > 0 || cached.length === 0) {
        return { chunks: verified, cacheHit: true };
      }
    }

    const mustFilters: Array<Record<string, unknown>> = [
      { key: 'tenantId', match: { value: input.tenantId } },
      { key: 'status', match: { value: 'ACTIVE' } },
    ];
    if (input.documentIds && input.documentIds.length > 0) {
      mustFilters.push({ key: 'documentId', match: { any: input.documentIds } });
    }

    const searchRes = await this.qdrant
      .getClient()
      .query(this.qdrant.chunksCollection, {
        query: input.queryEmbedding,
        limit: input.topK * 2,
        score_threshold: input.similarityThreshold,
        with_payload: true,
        filter: { must: mustFilters },
      })
      .then((r) => r.points)
      .catch(() => []);

    const scoreMap = new Map<string, number>();
    const candidateIds: string[] = [];
    for (const hit of searchRes) {
      const chunkId = typeof hit.payload?.chunkId === 'string' ? hit.payload.chunkId : null;
      if (chunkId && !scoreMap.has(chunkId)) {
        scoreMap.set(chunkId, hit.score);
        candidateIds.push(chunkId);
      }
    }

    const activeRows = await this.chunksRepo.findActiveChunksByIds(input.tenantId, candidateIds);
    const seenHashes = new Set<string>();
    const chunks: CachedRetrievedChunk[] = [];

    for (const row of activeRows) {
      if (seenHashes.has(row.content_hash)) continue;
      seenHashes.add(row.content_hash);
      chunks.push({
        chunkId: row.id,
        documentId: row.document_id,
        documentTitle: row.document_title,
        versionId: row.version_id,
        content: row.content,
        contentHash: row.content_hash,
        score: scoreMap.get(row.id) ?? 0,
        metadata: row.metadata,
      });
    }

    chunks.sort((a, b) => b.score - a.score);
    const topChunks = chunks.slice(0, input.topK);

    await this.retrievalCache.set(cacheKeyInput, topChunks);
    return { chunks: topChunks, cacheHit: false };
  }
}
