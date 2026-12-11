import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../../infrastructure/database/database.service.js';
import type { IngestionStatus } from '../../../../shared/interfaces/events.interface.js';
import type { IngestionJobEntity } from '../../domain/entities/document.entity.js';

@Injectable()
export class IngestionJobsRepository {
  constructor(private readonly db: DatabaseService) {}

  async createJob(params: {
    id: string;
    documentId: string;
    versionId: string;
    tenantId: string;
    priority?: number;
    retryCount?: number;
  }): Promise<IngestionJobEntity> {
    const res = await this.db.query<IngestionJobEntity>(
      `INSERT INTO ingestion_jobs
       (id, document_id, version_id, tenant_id, status, current_stage, priority, retry_count)
       VALUES ($1, $2, $3, $4, 'QUEUED', 'QUEUED', $5, $6)
       RETURNING *`,
      [
        params.id,
        params.documentId,
        params.versionId,
        params.tenantId,
        params.priority ?? 5,
        params.retryCount ?? 0,
      ],
    );
    return res.rows[0];
  }

  async attachBullmqJobId(jobId: string, bullmqJobId: string): Promise<void> {
    await this.db.query(
      `UPDATE ingestion_jobs
       SET bullmq_job_id = $1, status = 'QUEUED', current_stage = 'QUEUED', updated_at = NOW()
       WHERE id = $2`,
      [bullmqJobId, jobId],
    );
  }

  async findById(jobId: string): Promise<IngestionJobEntity | null> {
    const res = await this.db.query<IngestionJobEntity>(
      'SELECT * FROM ingestion_jobs WHERE id = $1',
      [jobId],
    );
    return res.rows[0] ?? null;
  }

  async findLatestByDocument(
    tenantId: string,
    documentId: string,
  ): Promise<IngestionJobEntity | null> {
    const res = await this.db.query<IngestionJobEntity>(
      `SELECT * FROM ingestion_jobs
       WHERE tenant_id = $1 AND document_id = $2
       ORDER BY created_at DESC LIMIT 1`,
      [tenantId, documentId],
    );
    return res.rows[0] ?? null;
  }

  async listByDocument(tenantId: string, documentId: string): Promise<IngestionJobEntity[]> {
    const res = await this.db.query<IngestionJobEntity>(
      `SELECT * FROM ingestion_jobs
       WHERE tenant_id = $1 AND document_id = $2
       ORDER BY created_at DESC`,
      [tenantId, documentId],
    );
    return res.rows;
  }

  async findActiveByTenant(tenantId: string): Promise<IngestionJobEntity[]> {
    const res = await this.db.query<IngestionJobEntity>(
      `SELECT * FROM ingestion_jobs
       WHERE tenant_id = $1
         AND status NOT IN ('COMPLETED', 'FAILED', 'CANCELLED')
       ORDER BY created_at DESC LIMIT 50`,
      [tenantId],
    );
    return res.rows;
  }

  async updateProgress(params: {
    jobId: string;
    status: IngestionStatus;
    stage: IngestionStatus;
    percentage: number;
    totalChunks?: number;
    processedChunks?: number;
    failedChunks?: number;
    checkpointData?: Record<string, unknown>;
    errorDetails?: { message: string; code?: string } | null;
    markStarted?: boolean;
    markCompleted?: boolean;
    retryCount?: number;
  }): Promise<IngestionJobEntity> {
    const res = await this.db.query<IngestionJobEntity>(
      `UPDATE ingestion_jobs
       SET status = $2,
           current_stage = $3,
           progress_percentage = $4,
           total_chunks = COALESCE($5, total_chunks),
           processed_chunks = COALESCE($6, processed_chunks),
           failed_chunks = COALESCE($7, failed_chunks),
           checkpoint_data = COALESCE($8::jsonb, checkpoint_data),
           error_details = CASE WHEN $9::jsonb IS NOT NULL THEN $9::jsonb ELSE error_details END,
           started_at = CASE WHEN $10 THEN COALESCE(started_at, NOW()) ELSE started_at END,
           completed_at = CASE WHEN $11 THEN NOW() ELSE completed_at END,
           retry_count = COALESCE($12, retry_count),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        params.jobId,
        params.status,
        params.stage,
        params.percentage,
        params.totalChunks ?? null,
        params.processedChunks ?? null,
        params.failedChunks ?? null,
        params.checkpointData ? JSON.stringify(params.checkpointData) : null,
        params.errorDetails ? JSON.stringify(params.errorDetails) : null,
        params.markStarted ?? false,
        params.markCompleted ?? false,
        params.retryCount ?? null,
      ],
    );
    return res.rows[0];
  }

  async isCancelled(jobId: string): Promise<boolean> {
    const res = await this.db.query<{ status: string }>(
      'SELECT status FROM ingestion_jobs WHERE id = $1',
      [jobId],
    );
    return res.rows[0]?.status === 'CANCELLED';
  }
}
