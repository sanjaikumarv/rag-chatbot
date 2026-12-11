import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { RedisService } from '../redis/redis.service.js';
import {
  DOCUMENT_CLEANUP_QUEUE,
  DOCUMENT_INGESTION_QUEUE,
} from './queue.constants.js';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [RedisService],
      useFactory: (redisService: RedisService) => ({
        connection: redisService.getBullMqConnectionOptions(),
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 2000 },
          removeOnComplete: 100,
          removeOnFail: 200,
        },
      }),
    }),
    BullModule.registerQueue(
      { name: DOCUMENT_INGESTION_QUEUE },
      { name: DOCUMENT_CLEANUP_QUEUE },
    ),
  ],
  exports: [BullModule],
})
export class QueueModule {}
