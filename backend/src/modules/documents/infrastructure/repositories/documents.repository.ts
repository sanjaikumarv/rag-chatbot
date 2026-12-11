import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../../../infrastructure/database/database.service.js';
import type { IngestionStatus } from '../../../../shared/interfaces/events.interface.js';
import type {
  DocumentEntity,
  DocumentVersionEntity,
} from '../../domain/entities/document.entity.js';

@Injectable()
export class DocumentsRepository {
  constructor(private readonly db: DatabaseService) {}

  async createWithVersionAndJob(params: {
    documentId: string;
    versionId: string;
    jobId: string;
    tenantId: string;
    userId: string;
    title: string;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    contentHash: string;
    storageKey: string;
    storageProvider: string;
    priority: number;
  }): Promise<{ document: DocumentEntity; version: DocumentVersionEntity }> {
    return this.db.withTransaction(async (client) => {
      const docRes = await client.query<DocumentEntity>(
        `INSERT INTO documents
         (id, tenant_id, created_by, title, original_filename, mime_type, size_bytes, current_version_id, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'UPLOADED')
         RETURNING *`,
        [
          params.documentId,
          params.tenantId,
          params.userId,
          params.title,
          params.originalFilename,
          params.mimeType,
          params.sizeBytes,
          params.versionId,
        ],
      );

      const verRes = await client.query<DocumentVersionEntity>(
        `INSERT INTO document_versions
         (id, document_id, tenant_id, version_number, content_hash, storage_key, storage_provider, status)
         VALUES ($1, $2, $3, 1, $4, $5, $6, 'UPLOADED')
         RETURNING *`,
        [
          params.versionId,
          params.documentId,
          params.tenantId,
          params.contentHash,
          params.storageKey,
          params.storageProvider,
        ],
      );

      await client.query(
        `INSERT INTO ingestion_jobs
         (id, document_id, version_id, tenant_id, status, current_stage, priority)
         VALUES ($1, $2, $3, $4, 'UPLOADED', 'UPLOADED', $5)`,
        [params.jobId, params.documentId, params.versionId, params.tenantId, params.priority],
      );

      await client.query(
        `INSERT INTO outbox_events (id, aggregate_type, aggregate_id, event_type, payload)
         VALUES ($1, 'document', $2, 'DOCUMENT_INGESTION_REQUESTED', $3::jsonb)`,
        [
          randomUUID(),
          params.documentId,
          JSON.stringify({
            tenantId: params.tenantId,
            documentId: params.documentId,
            versionId: params.versionId,
            jobId: params.jobId,
          }),
        ],
      );

      return { document: docRes.rows[0], version: verRes.rows[0] };
    });
  }

  async markOutboxPublished(documentId: string): Promise<void> {
    await this.db.query(
      `UPDATE outbox_events SET published_at = NOW()
       WHERE aggregate_id = $1 AND published_at IS NULL`,
      [documentId],
    );
  }

  async listByTenant(tenantId: string, limit: number, offset: number) {
    const [rowsRes, countRes] = await Promise.all([
      this.db.query<
        DocumentEntity & {
          progress_percentage: number | null;
          current_stage: string | null;
          chunk_count: number | null;
        }
      >(
        `SELECT d.*,
                j.progress_percentage,
                j.current_stage,
                v.chunk_count
         FROM documents d
         LEFT JOIN document_versions v ON v.id = d.current_version_id
         LEFT JOIN LATERAL (
           SELECT progress_percentage, current_stage
           FROM ingestion_jobs ij
           WHERE ij.document_id = d.id
           ORDER BY ij.created_at DESC
           LIMIT 1
         ) j ON true
         WHERE d.tenant_id = $1 AND d.deleted_at IS NULL
         ORDER BY d.created_at DESC
         LIMIT $2 OFFSET $3`,
        [tenantId, limit, offset],
      ),
      this.db.query<{ total: string }>(
        'SELECT COUNT(*)::text AS total FROM documents WHERE tenant_id = $1 AND deleted_at IS NULL',
        [tenantId],
      ),
    ]);
    return {
      items: rowsRes.rows,
      total: Number(countRes.rows[0]?.total ?? 0),
    };
  }

  async findById(tenantId: string, documentId: string): Promise<DocumentEntity | null> {
    const res = await this.db.query<DocumentEntity>(
      'SELECT * FROM documents WHERE id = $1 AND tenant_id = $2 AND deleted_at IS NULL',
      [documentId, tenantId],
    );
    return res.rows[0] ?? null;
  }

  async findVersions(tenantId: string, documentId: string): Promise<DocumentVersionEntity[]> {
    const res = await this.db.query<DocumentVersionEntity>(
      `SELECT * FROM document_versions
       WHERE document_id = $1 AND tenant_id = $2
       ORDER BY version_number DESC`,
      [documentId, tenantId],
    );
    return res.rows;
  }

  async updateStatus(
    tenantId: string,
    documentId: string,
    versionId: string,
    status: IngestionStatus,
    chunkCount?: number,
  ): Promise<void> {
    await this.db.withTransaction(async (client) => {
      await client.query(
        'UPDATE documents SET status = $1, updated_at = NOW() WHERE id = $2 AND tenant_id = $3',
        [status, documentId, tenantId],
      );
      await client.query(
        `UPDATE document_versions
         SET status = $1, chunk_count = COALESCE($2, chunk_count)
         WHERE id = $3 AND tenant_id = $4`,
        [status, chunkCount ?? null, versionId, tenantId],
      );
    });
  }

  async softDelete(tenantId: string, documentId: string): Promise<DocumentVersionEntity[]> {
    const versions = await this.findVersions(tenantId, documentId);
    await this.db.query(
      'UPDATE documents SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND tenant_id = $2',
      [documentId, tenantId],
    );
    return versions;
  }
}
