import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { DocumentIngestionJobData } from '../../infrastructure/queue/queue.constants.js';
import { QdrantService } from '../../infrastructure/qdrant/qdrant.service.js';
import { DocumentChunksRepository } from '../documents/infrastructure/repositories/document-chunks.repository.js';
import type { TextChunk } from './chunking/chunking.interface.js';

@Injectable()
export class IngestionVectorIndexerService {
  constructor(
    private readonly qdrant: QdrantService,
    private readonly chunksRepo: DocumentChunksRepository,
  ) {}

  async indexChunks(params: {
    data: DocumentIngestionJobData;
    documentTitle: string;
    chunks: TextChunk[];
    vectors: number[][];
  }): Promise<number> {
    const records = params.chunks.map((chunk, idx) => ({
      id: randomUUID(),
      chunkIndex: chunk.chunkIndex,
      content: chunk.content,
      contentHash: chunk.contentHash,
      tokenCount: chunk.tokenCount,
      metadata: { ...chunk.metadata, filename: params.data.filename },
      qdrantPointId: randomUUID(),
      vector: params.vectors[idx],
    }));

    await this.qdrant.ensureCollections();

    const client = this.qdrant.getClient();
    const batchSize = 64;
    for (let i = 0; i < records.length; i += batchSize) {
      const slice = records.slice(i, i + batchSize);
      await client.upsert(this.qdrant.chunksCollection, {
        wait: true,
        points: slice.map((item) => ({
          id: item.qdrantPointId,
          vector: item.vector,
          payload: {
            chunkId: item.id,
            tenantId: params.data.tenantId,
            documentId: params.data.documentId,
            versionId: params.data.versionId,
            documentTitle: params.documentTitle,
            chunkIndex: item.chunkIndex,
            contentHash: item.contentHash,
            status: 'ACTIVE',
          },
        })),
      });
    }

    await this.chunksRepo.replaceVersionChunks(
      params.data.tenantId,
      params.data.documentId,
      params.data.versionId,
      records,
    );

    return records.length;
  }
}
