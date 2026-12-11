import { Injectable } from '@nestjs/common';
import { RedisService } from '../../infrastructure/redis/redis.service.js';
import {
  getIngestionProgressChannel,
  type IngestionProgressEvent,
} from '../../shared/interfaces/events.interface.js';

@Injectable()
export class IngestionEventsPublisher {
  constructor(private readonly redis: RedisService) {}

  async publish(event: IngestionProgressEvent): Promise<void> {
    await this.redis.publish(getIngestionProgressChannel(event.tenantId), event);
  }
}
