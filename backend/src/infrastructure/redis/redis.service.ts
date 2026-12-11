import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis, type RedisOptions } from 'ioredis';
import type { AppEnv } from '../../config/env.schema.js';
import { StructuredLogger } from '../../common/logger/structured-logger.service.js';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;
  private subscriberClient: Redis | null = null;
  private readonly baseOptions: RedisOptions;

  constructor(
    configService: ConfigService<AppEnv, true>,
    private readonly logger: StructuredLogger,
  ) {
    this.baseOptions = {
      host: configService.get('REDIS_HOST', { infer: true }),
      port: configService.get('REDIS_PORT', { infer: true }),
      password: configService.get('REDIS_PASSWORD', { infer: true }),
      db: configService.get('REDIS_DB', { infer: true }),
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: true,
      retryStrategy: (times) => Math.min(times * 200, 3000),
    };

    this.client = new Redis(this.baseOptions);
    this.client.on('error', (err) => {
      this.logger.warn(`Redis client warning: ${err.message}`, 'Redis');
    });
  }

  getClient(): Redis {
    return this.client;
  }

  getBullMqConnectionOptions() {
    return {
      host: this.baseOptions.host ?? 'localhost',
      port: this.baseOptions.port ?? 6379,
      password: this.baseOptions.password,
      db: this.baseOptions.db ?? 0,
      maxRetriesPerRequest: null,
    };
  }

  createSubscriber(): Redis {
    if (!this.subscriberClient) {
      this.subscriberClient = new Redis(this.baseOptions);
      this.subscriberClient.on('error', (err) => {
        this.logger.warn(`Redis subscriber warning: ${err.message}`, 'Redis');
      });
    }
    return this.subscriberClient;
  }

  isAvailable(): boolean {
    return this.client.status === 'ready';
  }

  async ensureConnected(): Promise<boolean> {
    if (this.client.status === 'ready') {
      return true;
    }
    if (this.client.status === 'wait') {
      try {
        await this.client.connect();
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  async ping(): Promise<boolean> {
    try {
      const ok = await this.ensureConnected();
      if (!ok && this.client.status !== 'ready') {
        return false;
      }
      const res = await this.client.ping();
      return res === 'PONG';
    } catch {
      return false;
    }
  }

  async publish(channel: string, payload: unknown): Promise<void> {
    try {
      await this.ensureConnected();
      await this.client.publish(channel, JSON.stringify(payload));
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to publish to ${channel}: ${msg}`, 'Redis');
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([
      this.client.quit(),
      this.subscriberClient ? this.subscriberClient.quit() : Promise.resolve(),
    ]);
  }
}
