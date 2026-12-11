import { Global, Module } from '@nestjs/common';
import { RERANKER_PROVIDER_TOKEN } from '../../shared/interfaces/reranker.interface.js';
import { RerankerProviderFactory } from './reranker-provider.factory.js';

@Global()
@Module({
  providers: [
    RerankerProviderFactory,
    {
      provide: RERANKER_PROVIDER_TOKEN,
      inject: [RerankerProviderFactory],
      useFactory: (factory: RerankerProviderFactory) => factory.create(),
    },
  ],
  exports: [RERANKER_PROVIDER_TOKEN, RerankerProviderFactory],
})
export class RerankingModule {}
