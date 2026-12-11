import { Controller, MessageEvent, Param, ParseUUIDPipe, Query, Sse } from '@nestjs/common';
import { Observable } from 'rxjs';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { StructuredLogger } from '../../common/logger/structured-logger.service.js';
import type { AuthenticatedUser } from '../../common/types/auth-context.js';
import { RedisService } from '../../infrastructure/redis/redis.service.js';
import {
  getIngestionProgressChannel,
  type IngestionProgressEvent,
} from '../../shared/interfaces/events.interface.js';
import { IngestionJobsRepository } from '../documents/infrastructure/repositories/ingestion-jobs.repository.js';

@Controller('events')
export class NotificationsController {
  constructor(
    private readonly redis: RedisService,
    private readonly jobsRepo: IngestionJobsRepository,
    private readonly logger: StructuredLogger,
  ) {}

  @Sse('documents')
  streamTenantProgress(
    @CurrentUser() user: AuthenticatedUser,
    @Query('documentId') documentId?: string,
  ): Observable<MessageEvent> {
    return this.createProgressStream(user.tenantId, documentId);
  }

  @Sse('documents/:id')
  streamDocumentProgress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) documentId: string,
  ): Observable<MessageEvent> {
    return this.createProgressStream(user.tenantId, documentId);
  }

  private createProgressStream(tenantId: string, documentId?: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((observer) => {
      const channel = getIngestionProgressChannel(tenantId);
      const subscriber = this.redis.createSubscriber().duplicate();
      let closed = false;

      subscriber.on('error', (err) => {
        this.logger.warn(`Redis SSE subscriber error: ${err.message}`, 'Notifications');
      });

      const emitSnapshot = async () => {
        try {
          if (documentId) {
            const latest = await this.jobsRepo.findLatestByDocument(tenantId, documentId);
            if (latest && !closed) {
              observer.next({ data: this.toProgressEvent(latest) });
            }
          } else {
            const active = await this.jobsRepo.findActiveByTenant(tenantId);
            for (const job of active) {
              if (!closed) observer.next({ data: this.toProgressEvent(job) });
            }
          }
        } catch (err) {
          this.logger.warn(`SSE snapshot error: ${String(err)}`, 'Notifications');
        }
      };

      const onMessage = (incomingChannel: string, raw: string) => {
        if (closed || incomingChannel !== channel) return;
        try {
          const event = JSON.parse(raw) as IngestionProgressEvent;
          if (!documentId || event.documentId === documentId) {
            observer.next({ data: event });
          }
        } catch {
          // Ignore malformed event payloads
        }
      };

      subscriber.on('message', onMessage);
      void subscriber
        .subscribe(channel)
        .then(() => emitSnapshot())
        .catch((err) => {
          this.logger.warn(`Redis SSE subscribe failed: ${String(err)}`, 'Notifications');
        });

      const heartbeat = setInterval(() => {
        if (!closed) {
          observer.next({ type: 'ping', data: { timestamp: new Date().toISOString() } });
        }
      }, 15_000);

      return () => {
        closed = true;
        clearInterval(heartbeat);
        subscriber.off('message', onMessage);
        void subscriber.unsubscribe(channel).finally(() => subscriber.quit().catch(() => undefined));
      };
    });
  }

  private toProgressEvent(job: {
    tenant_id: string;
    document_id: string;
    version_id: string;
    id: string;
    current_stage: string;
    status: string;
    progress_percentage: number;
    processed_chunks: number;
    total_chunks: number;
    failed_chunks: number;
    updated_at: string;
    error_details: { message?: string } | null;
  }): IngestionProgressEvent {
    return {
      tenantId: job.tenant_id,
      documentId: job.document_id,
      versionId: job.version_id,
      jobId: job.id,
      stage: job.current_stage as IngestionProgressEvent['stage'],
      status: job.status as IngestionProgressEvent['status'],
      percentage: job.progress_percentage,
      processedChunks: job.processed_chunks,
      totalChunks: job.total_chunks,
      failedChunks: job.failed_chunks,
      timestamp: new Date(job.updated_at).toISOString(),
      errorMessage: job.error_details?.message,
    };
  }
}
