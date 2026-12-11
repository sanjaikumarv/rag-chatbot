import { Global, Module } from '@nestjs/common';
import { LLM_PROVIDER_TOKEN } from '../../shared/interfaces/llm.interface.js';
import { LlmProviderFactory } from './llm-provider.factory.js';

@Global()
@Module({
  providers: [
    LlmProviderFactory,
    {
      provide: LLM_PROVIDER_TOKEN,
      inject: [LlmProviderFactory],
      useFactory: (factory: LlmProviderFactory) => factory.create(),
    },
  ],
  exports: [LLM_PROVIDER_TOKEN, LlmProviderFactory],
})
export class LlmModule {}
