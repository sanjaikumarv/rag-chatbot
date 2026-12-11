import { Module } from '@nestjs/common';
import { DocumentLifecycleService } from './application/services/document-lifecycle.service.js';
import { DocumentsService } from './application/services/documents.service.js';
import { FileValidatorService } from './application/services/file-validator.service.js';
import { DocumentChunksRepository } from './infrastructure/repositories/document-chunks.repository.js';
import { DocumentsRepository } from './infrastructure/repositories/documents.repository.js';
import { IngestionJobsRepository } from './infrastructure/repositories/ingestion-jobs.repository.js';
import { DocumentsController } from './presentation/documents.controller.js';

@Module({
  controllers: [DocumentsController],
  providers: [
    DocumentsRepository,
    DocumentChunksRepository,
    IngestionJobsRepository,
    FileValidatorService,
    DocumentsService,
    DocumentLifecycleService,
  ],
  exports: [
    DocumentsRepository,
    DocumentChunksRepository,
    IngestionJobsRepository,
    DocumentsService,
    DocumentLifecycleService,
  ],
})
export class DocumentsModule {}
