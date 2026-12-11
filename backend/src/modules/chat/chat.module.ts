import { Module } from '@nestjs/common';
import { ConversationsModule } from '../conversations/conversations.module.js';
import { RetrievalModule } from '../retrieval/retrieval.module.js';
import { ChatController } from './chat.controller.js';
import { RagCacheCoordinator } from './rag-cache-coordinator.service.js';
import { RagPipelineService } from './rag-pipeline.service.js';
import { RagResponsePersisterService } from './rag-response-persister.service.js';

@Module({
  imports: [ConversationsModule, RetrievalModule],
  controllers: [ChatController],
  providers: [RagCacheCoordinator, RagResponsePersisterService, RagPipelineService],
})
export class ChatModule {}
