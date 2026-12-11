import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { StructuredLogger } from '../../common/logger/structured-logger.service.js';
import {
  DOCUMENT_INGESTION_QUEUE,
  type DocumentIngestionJobData,
} from '../../infrastructure/queue/queue.constants.js';
import { IngestionPipelineService } from '../../modules/ingestion/ingestion-pipeline.service.js';

@Processor(DOCUMENT_INGESTION_QUEUE, {
  concurrency: Number(process.env.WORKER_CONCURRENCY ?? 4),
})
export class DocumentProcessor extends WorkerHost {
  constructor(
    private readonly pipeline: IngestionPipelineService,
    private readonly logger: StructuredLogger,
  ) {
    super();
  }

  async process(job: Job<DocumentIngestionJobData>): Promise<void> {
    this.logger.log(
      `Processing ingestion job ${job.data.ingestionJobId} doc=${job.data.documentId} attempt=${job.attemptsMade + 1}`,
      'DocumentProcessor',
    );
    await this.pipeline.execute(job.data, job.attemptsMade);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<DocumentIngestionJobData> | undefined, error: Error): void {
    this.logger.error(
      `Ingestion job ${job?.data?.ingestionJobId ?? 'unknown'} failed: ${error.message}`,
      error.stack,
      'DocumentProcessor',
    );
  }
}
