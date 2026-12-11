import { Injectable } from '@nestjs/common';
import { TenantsService } from '../tenants/tenants.service.js';
import { RedisCacheStore } from './redis-cache.store.js';
import { SemanticResponseCacheStrategy } from './semantic-response.cache.js';

@Injectable()
export class CacheInvalidationService {
  constructor(
    private readonly tenantsService: TenantsService,
    private readonly redisStore: RedisCacheStore,
    private readonly semanticCache: SemanticResponseCacheStrategy,
  ) {}

  async invalidateTenantCorpusCaches(tenantId: string): Promise<number> {
    const newVersion = await this.tenantsService.bumpCorpusVersion(tenantId);
    await Promise.all([
      this.redisStore.deleteByPattern(`rag:cache:exact:${tenantId}:*`),
      this.redisStore.deleteByPattern(`rag:cache:ret:${tenantId}:*`),
      this.redisStore.deleteByPattern(`rag:cache:rerank:${tenantId}:*`),
      this.semanticCache.invalidateTenant(tenantId),
    ]);
    return newVersion;
  }
}
