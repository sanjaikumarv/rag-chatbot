import { InjectQueue } from '@nestjs/bullmq';
import { BadRequestException, Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { EntityNotFoundException } from '../../../../common/exceptions/app.exception.js';
import type { AuthenticatedUser } from '../../../../common/types/auth-context.js';
import {
  DOCUMENT_CLEANUP_QUEUE,
  DOCUMENT_INGESTION_QUEUE,
  type DocumentCleanupJobData,
  type DocumentIngestionJobData,
} from '../../../../infrastructure/queue/queue.constants.js';
import { RedisService } from '../../../../infrastructure/redis/redis.service.js';
import { getIngestionProgressChannel } from '../../../../shared/interfaces/events.interface.js';
import { AuditRepository } from '../../../audit/audit.repository.js';
import { CacheInvalidationService } from '../../../caching/cache-invalidation.service.js';
import { DocumentsRepository } from '../../infrastructure/repositories/documents.repository.js';
import { IngestionJobsRepository } from '../../infrastructure/repositories/ingestion-jobs.repository.js';

@Injectable()
export class DocumentLifecycleService {
  constructor(
    private readonly docsRepo: DocumentsRepository,
    private readonly jobsRepo: IngestionJobsRepository,
    @InjectQueue(DOCUMENT_INGESTION_QUEUE)
    private readonly ingestionQueue: Queue<DocumentIngestionJobData>,
    @InjectQueue(DOCUMENT_CLEANUP_QUEUE)
    private readonly cleanupQueue: Queue<DocumentCleanupJobData>,
    private readonly redis: RedisService,
    private readonly cacheInvalidation: CacheInvalidationService,
    private readonly auditRepo: AuditRepository,
  ) {}

  async cancelIngestion(user: AuthenticatedUser, documentId: string) {
    const latest = await this.jobsRepo.findLatestByDocument(user.tenantId, documentId);
    if (!latest) throw new EntityNotFoundException('IngestionJob', documentId);
    if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(latest.status)) {
      throw new BadRequestException(`Cannot cancel job in '${latest.status}' state`);
    }

    if (latest.bullmq_job_id) {
      const bullJob = await this.ingestionQueue.getJob(latest.bullmq_job_id);
      if (bullJob && (await bullJob.isWaiting())) {
        await bullJob.remove();
      }
    }

    const updated = await this.jobsRepo.updateProgress({
      jobId: latest.id,
      status: 'CANCELLED',
      stage: 'CANCELLED',
      percentage: latest.progress_percentage,
      markCompleted: true,
    });
    await this.docsRepo.updateStatus(user.tenantId, documentId, latest.version_id, 'CANCELLED');

    await this.redis.publish(getIngestionProgressChannel(user.tenantId), {
      tenantId: user.tenantId,
      documentId,
      versionId: latest.version_id,
      jobId: latest.id,
      stage: 'CANCELLED',
      status: 'CANCELLED',
      percentage: latest.progress_percentage,
      processedChunks: latest.processed_chunks,
      totalChunks: latest.total_chunks,
      failedChunks: latest.failed_chunks,
      timestamp: new Date().toISOString(),
    });

    return updated;
  }

  async retryOrReprocess(user: AuthenticatedUser, documentId: string, reprocess: boolean) {
    const doc = await this.docsRepo.findById(user.tenantId, documentId);
    if (!doc || !doc.current_version_id) {
      throw new EntityNotFoundException('Document', documentId);
    }
    const versions = await this.docsRepo.findVersions(user.tenantId, documentId);
    const version = versions.find((v) => v.id === doc.current_version_id) ?? versions[0];
    if (!version) throw new EntityNotFoundException('DocumentVersion', documentId);

    const prevJob = await this.jobsRepo.findLatestByDocument(user.tenantId, documentId);
    const newJobId = randomUUID();
    await this.jobsRepo.createJob({
      id: newJobId,
      documentId,
      versionId: version.id,
      tenantId: user.tenantId,
      priority: 4,
      retryCount: reprocess ? 0 : (prevJob?.retry_count ?? 0) + 1,
    });
    await this.docsRepo.updateStatus(user.tenantId, documentId, version.id, 'QUEUED');

    const bullJob = await this.ingestionQueue.add(
      'ingest-document',
      {
        tenantId: user.tenantId,
        documentId,
        versionId: version.id,
        ingestionJobId: newJobId,
        storageKey: version.storage_key,
        mimeType: doc.mime_type,
        filename: doc.original_filename,
        contentHash: version.content_hash,
        reprocess,
      },
      { priority: 4, jobId: newJobId },
    );

    if (bullJob.id) {
      await this.jobsRepo.attachBullmqJobId(newJobId, String(bullJob.id));
    }

    return { jobId: newJobId, bullmqJobId: bullJob.id, status: 'QUEUED' };
  }

  async deleteDocument(user: AuthenticatedUser, documentId: string) {
    const doc = await this.docsRepo.findById(user.tenantId, documentId);
    if (!doc) throw new EntityNotFoundException('Document', documentId);

    const versions = await this.docsRepo.softDelete(user.tenantId, documentId);
    await this.cacheInvalidation.invalidateTenantCorpusCaches(user.tenantId);

    await this.cleanupQueue.add('cleanup-document', {
      tenantId: user.tenantId,
      documentId,
      obsoleteVersionIds: versions.map((v) => v.id),
      obsoleteStorageKeys: versions.map((v) => v.storage_key),
    });

    await this.auditRepo.record({
      tenantId: user.tenantId,
      userId: user.userId,
      action: 'DOCUMENT_DELETED',
      resourceType: 'document',
      resourceId: documentId,
    });

    return { deleted: true, documentId };
  }
}
