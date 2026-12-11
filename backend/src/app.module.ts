import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { CommonModule } from './common/common.module.js';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor.js';
import { validateEnv } from './config/env.config.js';
import type { AppEnv } from './config/env.schema.js';
import { DatabaseModule } from './infrastructure/database/database.module.js';
import { QdrantModule } from './infrastructure/qdrant/qdrant.module.js';
import { QueueModule } from './infrastructure/queue/queue.module.js';
import { RedisModule } from './infrastructure/redis/redis.module.js';
import { StorageModule } from './infrastructure/storage/storage.module.js';
import { AnalyticsModule } from './modules/analytics/analytics.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CachingModule } from './modules/caching/caching.module.js';
import { ChatModule } from './modules/chat/chat.module.js';
import { ConversationsModule } from './modules/conversations/conversations.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { EmbeddingsModule } from './modules/embeddings/embeddings.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { LlmModule } from './modules/llm/llm.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { RerankingModule } from './modules/reranking/reranking.module.js';
import { RetrievalModule } from './modules/retrieval/retrieval.module.js';
import { TenantsModule } from './modules/tenants/tenants.module.js';
import { WorkerModule } from './worker/worker.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'backend',
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>) => [
        {
          ttl: config.get('RATE_LIMIT_TTL_MS', { infer: true }),
          limit: config.get('RATE_LIMIT_MAX', { infer: true }),
        },
      ],
    }),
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
    RerankingModule,
    LlmModule,
    AuthModule,
    DocumentsModule,
    NotificationsModule,
    ConversationsModule,
    RetrievalModule,
    ChatModule,
    HealthModule,
    WorkerModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
  ],
})
export class AppModule {}
