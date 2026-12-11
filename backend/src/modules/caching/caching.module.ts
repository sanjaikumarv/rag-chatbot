import { Global, Module } from '@nestjs/common';
import { CacheInvalidationService } from './cache-invalidation.service.js';
import { CacheMetricsService } from './cache-metrics.service.js';
import { DocumentProcessingCacheStrategy } from './document-processing.cache.js';
import { EmbeddingCacheStrategy } from './embedding.cache.js';
import { ExactResponseCacheStrategy } from './exact-response.cache.js';
import { PromptPrefixBuilder } from './prompt-prefix.helper.js';
import { RedisCacheStore } from './redis-cache.store.js';
import { RerankingCacheStrategy } from './reranking.cache.js';
import { RetrievalCacheStrategy } from './retrieval.cache.js';
import { SemanticResponseCacheStrategy } from './semantic-response.cache.js';

@Global()
@Module({
  providers: [
    CacheMetricsService,
    RedisCacheStore,
    ExactResponseCacheStrategy,
    SemanticResponseCacheStrategy,
    EmbeddingCacheStrategy,
    RetrievalCacheStrategy,
    RerankingCacheStrategy,
    DocumentProcessingCacheStrategy,
    PromptPrefixBuilder,
    CacheInvalidationService,
  ],
  exports: [
    CacheMetricsService,
    RedisCacheStore,
    ExactResponseCacheStrategy,
    SemanticResponseCacheStrategy,
    EmbeddingCacheStrategy,
    RetrievalCacheStrategy,
    RerankingCacheStrategy,
    DocumentProcessingCacheStrategy,
    PromptPrefixBuilder,
    CacheInvalidationService,
  ],
})
export class CachingModule {}
