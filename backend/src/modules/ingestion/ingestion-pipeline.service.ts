import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import type { DocumentIngestionJobData } from '../../infrastructure/queue/queue.constants.js';
import type { IngestionStatus } from '../../shared/interfaces/events.interface.js';
import {
  STORAGE_PROVIDER_TOKEN,
  type StorageProvider,
} from '../../shared/interfaces/storage.interface.js';
import { CacheInvalidationService } from '../caching/cache-invalidation.service.js';
import { DocumentProcessingCacheStrategy } from '../caching/document-processing.cache.js';
import { DocumentsRepository } from '../documents/infrastructure/repositories/documents.repository.js';
import { IngestionJobsRepository } from '../documents/infrastructure/repositories/ingestion-jobs.repository.js';
import { CachedEmbeddingService } from '../embeddings/cached-embedding.service.js';
import { IngestionEventsPublisher } from '../notifications/ingestion-events.publisher.js';
import { TenantsService } from '../tenants/tenants.service.js';
import { RecursiveChunkingStrategy } from './chunking/recursive-chunking.strategy.js';
import { TextCleanerService } from './cleaners/text-cleaner.service.js';
import { DocumentExtractorFactory } from './extractors/document-extractor.factory.js';
import { IngestionVectorIndexerService } from './ingestion-vector-indexer.service.js';

export class IngestionCancelledError extends Error {
  constructor() {
    super('Ingestion job was cancelled');
  }
}

@Injectable()
export class IngestionPipelineService {
  constructor(
    @Inject(STORAGE_PROVIDER_TOKEN) private readonly storage: StorageProvider,
    private readonly extractorFactory: DocumentExtractorFactory,
    private readonly cleaner: TextCleanerService,
    private readonly chunker: RecursiveChunkingStrategy,
    private readonly docProcCache: DocumentProcessingCacheStrategy,
    private readonly embeddings: CachedEmbeddingService,
    private readonly vectorIndexer: IngestionVectorIndexerService,
    private readonly docsRepo: DocumentsRepository,
    private readonly jobsRepo: IngestionJobsRepository,
    private readonly eventsPublisher: IngestionEventsPublisher,
    private readonly tenantsService: TenantsService,
    private readonly cacheInvalidation: CacheInvalidationService,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  async execute(data: DocumentIngestionJobData, retryAttempt = 0): Promise<void> {
    const existingJob = await this.jobsRepo.findById(data.ingestionJobId);
    if (existingJob?.status === 'COMPLETED' && !data.reprocess) return;

    await this.assertNotCancelled(data);

    try {
      await this.reportStage(data, 'EXTRACTING', 15, { markStarted: true, retryCount: retryAttempt });
      const extracted = await this.extractWithCache(data);
      await this.assertNotCancelled(data);

      await this.reportStage(data, 'CLEANING', 30);
      const cleaned = await this.cleanWithCache(data, extracted);
      await this.assertNotCancelled(data);

      await this.reportStage(data, 'CHUNKING', 45);
      const chunks = await this.chunkWithCache(data, cleaned);
      await this.reportStage(data, 'EMBEDDING', 50, {
        totalChunks: chunks.length,
        processedChunks: 0,
      });

      const settings = await this.tenantsService.getSettings(data.tenantId);
      const batchSize = this.configService.get('EMBEDDING_BATCH_SIZE', { infer: true });
      const { vectors } = await this.embeddings.embedDocumentsBatch(
        chunks.map((c) => c.content),
        {
          tenantId: data.tenantId,
          provider: settings.embedding_provider,
          model: settings.embedding_model,
          batchSize,
        },
      );

      await this.assertNotCancelled(data);
      await this.reportStage(data, 'INDEXING', 85, {
        totalChunks: chunks.length,
        processedChunks: chunks.length,
      });

      const doc = await this.docsRepo.findById(data.tenantId, data.documentId);
      const indexedCount = await this.vectorIndexer.indexChunks({
        data,
        documentTitle: doc?.title ?? data.filename,
        chunks,
        vectors,
      });

      await this.docsRepo.updateStatus(
        data.tenantId,
        data.documentId,
        data.versionId,
        'COMPLETED',
        indexedCount,
      );
      await this.reportStage(data, 'COMPLETED', 100, {
        totalChunks: indexedCount,
        processedChunks: indexedCount,
        markCompleted: true,
      });
      await this.cacheInvalidation.invalidateTenantCorpusCaches(data.tenantId);
    } catch (error) {
      if (error instanceof IngestionCancelledError) return;
      const message = error instanceof Error ? error.message : 'Unknown ingestion failure';
      await this.docsRepo.updateStatus(data.tenantId, data.documentId, data.versionId, 'FAILED');
      await this.reportStage(data, 'FAILED', 0, {
        errorDetails: { message },
        markCompleted: true,
      });
      throw error;
    }
  }

  private async extractWithCache(data: DocumentIngestionJobData): Promise<string> {
    const cached = await this.docProcCache.getTextStage('extracted', data.contentHash, 'v1');
    if (cached !== null) return cached;
    const buffer = await this.storage.getObjectBuffer(data.storageKey);
    const extractor = this.extractorFactory.create(data.mimeType, data.filename);
    const result = await extractor.extract(buffer, data.filename);
    await this.docProcCache.setTextStage('extracted', data.contentHash, 'v1', result.text);
    return result.text;
  }

  private async cleanWithCache(data: DocumentIngestionJobData, rawText: string): Promise<string> {
    const cached = await this.docProcCache.getTextStage('cleaned', data.contentHash, 'v1');
    if (cached !== null) return cached;
    const cleaned = this.cleaner.clean(rawText);
    await this.docProcCache.setTextStage('cleaned', data.contentHash, 'v1', cleaned);
    return cleaned;
  }

  private async chunkWithCache(data: DocumentIngestionJobData, cleanedText: string) {
    const cached = await this.docProcCache.getChunks(data.contentHash, this.chunker.strategyName);
    if (cached !== null) return cached;
    const chunks = this.chunker.chunk(cleanedText, { chunkSize: 1000, chunkOverlap: 150 });
    await this.docProcCache.setChunks(data.contentHash, this.chunker.strategyName, chunks);
    return chunks;
  }

  private async assertNotCancelled(data: DocumentIngestionJobData): Promise<void> {
    if (await this.jobsRepo.isCancelled(data.ingestionJobId)) {
      throw new IngestionCancelledError();
    }
  }

  private async reportStage(
    data: DocumentIngestionJobData,
    stage: IngestionStatus,
    percentage: number,
    extra: {
      totalChunks?: number;
      processedChunks?: number;
      errorDetails?: { message: string };
      markStarted?: boolean;
      markCompleted?: boolean;
      retryCount?: number;
    } = {},
  ): Promise<void> {
    const updated = await this.jobsRepo.updateProgress({
      jobId: data.ingestionJobId,
      status: stage,
      stage,
      percentage,
      totalChunks: extra.totalChunks,
      processedChunks: extra.processedChunks,
      errorDetails: extra.errorDetails,
      markStarted: extra.markStarted,
      markCompleted: extra.markCompleted,
      retryCount: extra.retryCount,
    });
    if (stage !== 'COMPLETED' && stage !== 'FAILED') {
      await this.docsRepo.updateStatus(data.tenantId, data.documentId, data.versionId, stage);
    }
    await this.eventsPublisher.publish({
      tenantId: data.tenantId,
      documentId: data.documentId,
      versionId: data.versionId,
      jobId: data.ingestionJobId,
      stage,
      status: stage,
      percentage,
      processedChunks: updated.processed_chunks,
      totalChunks: updated.total_chunks,
      failedChunks: updated.failed_chunks,
      timestamp: new Date().toISOString(),
      errorMessage: extra.errorDetails?.message,
    });
  }
}
