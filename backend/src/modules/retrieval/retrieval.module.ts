import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module.js';
import { RerankedRetrievalService } from './reranked-retrieval.service.js';
import { RetrievalService } from './retrieval.service.js';

@Module({
  imports: [DocumentsModule],
  providers: [RetrievalService, RerankedRetrievalService],
  exports: [RetrievalService, RerankedRetrievalService],
})
export class RetrievalModule {}
