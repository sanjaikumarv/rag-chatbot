import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CommonModule } from '../common/common.module.js';
import { validateEnv } from '../config/env.config.js';
import { DatabaseModule } from '../infrastructure/database/database.module.js';
import { QdrantModule } from '../infrastructure/qdrant/qdrant.module.js';
import { QueueModule } from '../infrastructure/queue/queue.module.js';
import { RedisModule } from '../infrastructure/redis/redis.module.js';
import { StorageModule } from '../infrastructure/storage/storage.module.js';
import { AnalyticsModule } from '../modules/analytics/analytics.module.js';
import { AuditModule } from '../modules/audit/audit.module.js';
import { CachingModule } from '../modules/caching/caching.module.js';
import { DocumentsModule } from '../modules/documents/documents.module.js';
import { EmbeddingsModule } from '../modules/embeddings/embeddings.module.js';
import { IngestionModule } from '../modules/ingestion/ingestion.module.js';
import { NotificationsModule } from '../modules/notifications/notifications.module.js';
import { TenantsModule } from '../modules/tenants/tenants.module.js';
import { CleanupProcessor } from './processors/cleanup.processor.js';
import { DocumentProcessor } from './processors/document.processor.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    CommonModule,
    DatabaseModule,
    RedisModule,
    QdrantModule,
    StorageModule,
    QueueModule,
    AuditModule,
    TenantsModule,
    CachingModule,
    AnalyticsModule,
    EmbeddingsModule,
    DocumentsModule,
    NotificationsModule,
    IngestionModule,
  ],
  providers: [DocumentProcessor, CleanupProcessor],
})
export class WorkerModule {}
