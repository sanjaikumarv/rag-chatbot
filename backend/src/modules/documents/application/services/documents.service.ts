import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { createHash, randomUUID } from 'node:crypto';
import { EntityNotFoundException } from '../../../../common/exceptions/app.exception.js';
import type { AuthenticatedUser } from '../../../../common/types/auth-context.js';
import {
  DOCUMENT_INGESTION_QUEUE,
  type DocumentIngestionJobData,
} from '../../../../infrastructure/queue/queue.constants.js';
import {
  STORAGE_PROVIDER_TOKEN,
  type StorageProvider,
} from '../../../../shared/interfaces/storage.interface.js';
import { AuditRepository } from '../../../audit/audit.repository.js';
import { DocumentsRepository } from '../../infrastructure/repositories/documents.repository.js';
import { IngestionJobsRepository } from '../../infrastructure/repositories/ingestion-jobs.repository.js';
import { FileValidatorService, type UploadedDocumentFile } from './file-validator.service.js';

@Injectable()
export class DocumentsService {
  constructor(
    private readonly docsRepo: DocumentsRepository,
    private readonly jobsRepo: IngestionJobsRepository,
    private readonly fileValidator: FileValidatorService,
    @Inject(STORAGE_PROVIDER_TOKEN) private readonly storage: StorageProvider,
    @InjectQueue(DOCUMENT_INGESTION_QUEUE)
    private readonly ingestionQueue: Queue<DocumentIngestionJobData>,
    private readonly auditRepo: AuditRepository,
  ) {}

  async uploadDocument(
    user: AuthenticatedUser,
    file: UploadedDocumentFile | undefined,
    options: { title?: string; priority?: number },
  ) {
    const validated = this.fileValidator.validate(file);
    const documentId = randomUUID();
    const versionId = randomUUID();
    const jobId = randomUUID();
    const contentHash = createHash('sha256').update(validated.buffer).digest('hex');
    const storageKey = `tenants/${user.tenantId}/documents/${documentId}/${versionId}/${validated.sanitizedFilename}`;

    await this.storage.putObject({
      key: storageKey,
      body: validated.buffer,
      contentType: validated.mimeType,
      sizeBytes: validated.sizeBytes,
    });

    const title = options.title ?? validated.originalFilename;
    const priority = options.priority ?? 5;

    const { document, version } = await this.docsRepo.createWithVersionAndJob({
      documentId,
      versionId,
      jobId,
      tenantId: user.tenantId,
      userId: user.userId,
      title,
      originalFilename: validated.originalFilename,
      mimeType: validated.mimeType,
      sizeBytes: validated.sizeBytes,
      contentHash,
      storageKey,
      storageProvider: this.storage.providerName,
      priority,
    });

    const bullJob = await this.ingestionQueue.add(
      'ingest-document',
      {
        tenantId: user.tenantId,
        documentId,
        versionId,
        ingestionJobId: jobId,
        storageKey,
        mimeType: validated.mimeType,
        filename: validated.originalFilename,
        contentHash,
      },
      { priority, jobId },
    );

    if (bullJob.id) {
      await this.jobsRepo.attachBullmqJobId(jobId, String(bullJob.id));
    }

    await this.docsRepo.markOutboxPublished(documentId);
    await this.auditRepo.record({
      tenantId: user.tenantId,
      userId: user.userId,
      action: 'DOCUMENT_UPLOADED',
      resourceType: 'document',
      resourceId: documentId,
      details: { filename: validated.originalFilename, sizeBytes: validated.sizeBytes },
    });

    return {
      document,
      version,
      jobId,
      bullmqJobId: bullJob.id,
      status: 'QUEUED',
    };
  }

  listDocuments(tenantId: string, page: number, limit: number) {
    return this.docsRepo.listByTenant(tenantId, limit, (page - 1) * limit);
  }

  async getDocumentDetails(tenantId: string, documentId: string) {
    const document = await this.docsRepo.findById(tenantId, documentId);
    if (!document) {
      throw new EntityNotFoundException('Document', documentId);
    }
    const [versions, latestJob, history] = await Promise.all([
      this.docsRepo.findVersions(tenantId, documentId),
      this.jobsRepo.findLatestByDocument(tenantId, documentId),
      this.jobsRepo.listByDocument(tenantId, documentId),
    ]);
    return { document, versions, latestJob, history };
  }

  async getIngestionStatus(tenantId: string, documentId: string) {
    const doc = await this.docsRepo.findById(tenantId, documentId);
    if (!doc) throw new EntityNotFoundException('Document', documentId);
    const job = await this.jobsRepo.findLatestByDocument(tenantId, documentId);
    return { documentId, status: doc.status, job };
  }

  async getIngestionHistory(tenantId: string, documentId: string) {
    const doc = await this.docsRepo.findById(tenantId, documentId);
    if (!doc) throw new EntityNotFoundException('Document', documentId);
    return this.jobsRepo.listByDocument(tenantId, documentId);
  }
}
