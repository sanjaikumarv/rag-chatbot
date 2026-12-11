import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import type { AppEnv } from '../../config/env.schema.js';
import { RedisService } from '../../infrastructure/redis/redis.service.js';
import type { CacheLayerName } from '../../shared/interfaces/cache.interface.js';
import { CacheMetricsService } from './cache-metrics.service.js';

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function normalizeQueryText(query: string): string {
  return query.trim().replace(/\s+/g, ' ').toLowerCase();
}

@Injectable()
export class RedisCacheStore {
  constructor(
    private readonly redis: RedisService,
    private readonly configService: ConfigService<AppEnv, true>,
    private readonly metrics: CacheMetricsService,
  ) {}

  isCacheEnabled(): boolean {
    return this.configService.get('CACHE_ENABLED', { infer: true });
  }

  async getJson<T>(layer: CacheLayerName, key: string, bypass = false): Promise<T | null> {
    if (bypass || !this.isCacheEnabled()) {
      this.metrics.recordMiss(layer);
      return null;
    }

    try {
      const ok = await this.redis.ensureConnected();
      if (!ok) {
        this.metrics.recordMiss(layer);
        return null;
      }
      const raw = await this.redis.getClient().get(key);
      if (!raw) {
        this.metrics.recordMiss(layer);
        return null;
      }
      this.metrics.recordHit(layer);
      return JSON.parse(raw) as T;
    } catch {
      this.metrics.recordError(layer);
      return null;
    }
  }

  async setJson<T>(
    layer: CacheLayerName,
    key: string,
    value: T,
    ttlSeconds: number,
  ): Promise<void> {
    if (!this.isCacheEnabled()) {
      return;
    }
    try {
      const ok = await this.redis.ensureConnected();
      if (!ok) return;
      await this.redis.getClient().set(key, JSON.stringify(value), 'EX', Math.max(1, ttlSeconds));
      this.metrics.recordWrite(layer);
    } catch {
      this.metrics.recordError(layer);
    }
  }

  async mgetJson<T>(layer: CacheLayerName, keys: string[], bypass = false): Promise<(T | null)[]> {
    if (keys.length === 0) return [];
    if (bypass || !this.isCacheEnabled()) {
      keys.forEach(() => this.metrics.recordMiss(layer));
      return keys.map(() => null);
    }

    try {
      const ok = await this.redis.ensureConnected();
      if (!ok) {
        keys.forEach(() => this.metrics.recordMiss(layer));
        return keys.map(() => null);
      }
      const rows = await this.redis.getClient().mget(keys);
      return rows.map((raw) => {
        if (!raw) {
          this.metrics.recordMiss(layer);
          return null;
        }
        this.metrics.recordHit(layer);
        return JSON.parse(raw) as T;
      });
    } catch {
      this.metrics.recordError(layer);
      return keys.map(() => null);
    }
  }

  async deleteByPattern(pattern: string): Promise<number> {
    try {
      const ok = await this.redis.ensureConnected();
      if (!ok) return 0;
      const client = this.redis.getClient();
      let cursor = '0';
      let deleted = 0;
      do {
        const [nextCursor, keys] = await client.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = nextCursor;
        if (keys.length > 0) {
          deleted += await client.del(...keys);
        }
      } while (cursor !== '0');
      return deleted;
    } catch {
      return 0;
    }
  }
}
