import { Global, Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module.js';
import { IngestionEventsPublisher } from './ingestion-events.publisher.js';
import { NotificationsController } from './notifications.controller.js';

@Global()
@Module({
  imports: [DocumentsModule],
  controllers: [NotificationsController],
  providers: [IngestionEventsPublisher],
  exports: [IngestionEventsPublisher],
})
export class NotificationsModule {}
