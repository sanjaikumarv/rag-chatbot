import { Global, Module } from '@nestjs/common';
import { EMBEDDING_PROVIDER_TOKEN } from '../../shared/interfaces/embedding.interface.js';
import { CachedEmbeddingService } from './cached-embedding.service.js';
import { EmbeddingProviderFactory } from './embedding-provider.factory.js';

@Global()
@Module({
  providers: [
    EmbeddingProviderFactory,
    CachedEmbeddingService,
    {
      provide: EMBEDDING_PROVIDER_TOKEN,
      inject: [EmbeddingProviderFactory],
      useFactory: (factory: EmbeddingProviderFactory) => factory.create(),
    },
  ],
  exports: [EMBEDDING_PROVIDER_TOKEN, EmbeddingProviderFactory, CachedEmbeddingService],
})
export class EmbeddingsModule {}
