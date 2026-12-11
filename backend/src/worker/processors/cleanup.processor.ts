import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject } from '@nestjs/common';
import type { Job } from 'bullmq';
import { StructuredLogger } from '../../common/logger/structured-logger.service.js';
import { QdrantService } from '../../infrastructure/qdrant/qdrant.service.js';
import {
  DOCUMENT_CLEANUP_QUEUE,
  type DocumentCleanupJobData,
} from '../../infrastructure/queue/queue.constants.js';
import {
  STORAGE_PROVIDER_TOKEN,
  type StorageProvider,
} from '../../shared/interfaces/storage.interface.js';

@Processor(DOCUMENT_CLEANUP_QUEUE, { concurrency: 2 })
export class CleanupProcessor extends WorkerHost {
  constructor(
    private readonly qdrant: QdrantService,
    @Inject(STORAGE_PROVIDER_TOKEN) private readonly storage: StorageProvider,
    private readonly logger: StructuredLogger,
  ) {
    super();
  }

  async process(job: Job<DocumentCleanupJobData>): Promise<void> {
    const { tenantId, documentId, obsoleteStorageKeys } = job.data;
    try {
      await this.qdrant.getClient().delete(this.qdrant.chunksCollection, {
        wait: true,
        filter: {
          must: [
            { key: 'tenantId', match: { value: tenantId } },
            { key: 'documentId', match: { value: documentId } },
          ],
        },
      });
    } catch (error) {
      this.logger.warn(`Qdrant cleanup warning for doc=${documentId}: ${String(error)}`, 'Cleanup');
    }

    for (const key of obsoleteStorageKeys) {
      await this.storage.deleteObject(key).catch(() => undefined);
    }
    this.logger.log(`Cleaned up obsolete artifacts for doc=${documentId}`, 'Cleanup');
  }
}
