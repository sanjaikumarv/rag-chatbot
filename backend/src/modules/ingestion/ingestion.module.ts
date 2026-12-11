import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { RecursiveChunkingStrategy } from './chunking/recursive-chunking.strategy.js';
import { TextCleanerService } from './cleaners/text-cleaner.service.js';
import { DocumentExtractorFactory } from './extractors/document-extractor.factory.js';
import { IngestionPipelineService } from './ingestion-pipeline.service.js';
import { IngestionVectorIndexerService } from './ingestion-vector-indexer.service.js';

@Module({
  imports: [DocumentsModule, NotificationsModule],
  providers: [
    DocumentExtractorFactory,
    TextCleanerService,
    RecursiveChunkingStrategy,
    IngestionVectorIndexerService,
    IngestionPipelineService,
  ],
  exports: [
    DocumentExtractorFactory,
    TextCleanerService,
    RecursiveChunkingStrategy,
    IngestionVectorIndexerService,
    IngestionPipelineService,
  ],
})
export class IngestionModule {}
