import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import type { RerankerProvider } from '../../shared/interfaces/reranker.interface.js';
import { CohereRerankerAdapter } from './adapters/cohere-reranker.adapter.js';
import { HybridRrfRerankerAdapter } from './adapters/hybrid-rrf-reranker.adapter.js';
import { JinaRerankerAdapter } from './adapters/jina-reranker.adapter.js';

@Injectable()
export class RerankerProviderFactory {
  constructor(private readonly configService: ConfigService<AppEnv, true>) {}

  create(overrideProvider?: string): RerankerProvider {
    const provider =
      overrideProvider ?? this.configService.get('RERANKER_PROVIDER', { infer: true });
    const model = this.configService.get('RERANKER_MODEL', { infer: true });

    switch (provider) {
      case 'cohere':
        return new CohereRerankerAdapter(
          this.configService.get('COHERE_API_KEY', { infer: true }) ?? '',
          model,
        );
      case 'jina':
        return new JinaRerankerAdapter(
          this.configService.get('JINA_API_KEY', { infer: true }) ?? '',
          model,
        );
      case 'hybrid-rrf':
      default:
        return new HybridRrfRerankerAdapter();
    }
  }
}
