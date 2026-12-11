import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../../infrastructure/database/database.service.js';
import type { DocumentChunkEntity } from '../../domain/entities/document.entity.js';

@Injectable()
export class DocumentChunksRepository {
  constructor(private readonly db: DatabaseService) {}

  async replaceVersionChunks(
    tenantId: string,
    documentId: string,
    versionId: string,
    chunks: Array<{
      id: string;
      chunkIndex: number;
      content: string;
      contentHash: string;
      tokenCount: number;
      metadata: Record<string, unknown>;
      qdrantPointId: string;
    }>,
  ): Promise<void> {
    await this.db.withTransaction(async (client) => {
      await client.query('DELETE FROM document_chunks WHERE version_id = $1 AND tenant_id = $2', [
        versionId,
        tenantId,
      ]);
      for (const c of chunks) {
        await client.query(
          `INSERT INTO document_chunks
           (id, document_id, version_id, tenant_id, chunk_index, content, content_hash, token_count, metadata, qdrant_point_id, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, 'INDEXED')`,
          [
            c.id,
            documentId,
            versionId,
            tenantId,
            c.chunkIndex,
            c.content,
            c.contentHash,
            c.tokenCount,
            JSON.stringify(c.metadata),
            c.qdrantPointId,
          ],
        );
      }
    });
  }

  async findActiveChunksByIds(
    tenantId: string,
    chunkIds: string[],
  ): Promise<Array<DocumentChunkEntity & { document_title: string }>> {
    if (chunkIds.length === 0) return [];
    const res = await this.db.query<DocumentChunkEntity & { document_title: string }>(
      `SELECT dc.*, d.title AS document_title
       FROM document_chunks dc
       INNER JOIN documents d ON d.id = dc.document_id
       WHERE dc.tenant_id = $1
         AND dc.id = ANY($2::uuid[])
         AND dc.status = 'INDEXED'
         AND d.deleted_at IS NULL
         AND d.status = 'COMPLETED'
         AND d.current_version_id = dc.version_id`,
      [tenantId, chunkIds],
    );
    return res.rows;
  }
}
