import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import type { EmbeddingProvider } from '../../shared/interfaces/embedding.interface.js';
import { DeterministicEmbeddingAdapter } from './adapters/deterministic-embedding.adapter.js';
import { OllamaEmbeddingAdapter } from './adapters/ollama-embedding.adapter.js';
import { OpenAiEmbeddingAdapter } from './adapters/openai-embedding.adapter.js';

@Injectable()
export class EmbeddingProviderFactory {
  constructor(private readonly configService: ConfigService<AppEnv, true>) {}

  create(overrideProvider?: string, overrideModel?: string): EmbeddingProvider {
    const provider =
      overrideProvider ?? this.configService.get('EMBEDDING_PROVIDER', { infer: true });
    const model = overrideModel ?? this.configService.get('EMBEDDING_MODEL', { infer: true });
    const dimensions = this.configService.get('EMBEDDING_DIMENSIONS', { infer: true });

    switch (provider) {
      case 'ollama':
        return new OllamaEmbeddingAdapter(
          this.configService.get('OLLAMA_BASE_URL', { infer: true }),
          model,
          dimensions,
        );
      case 'local-deterministic':
        return new DeterministicEmbeddingAdapter(model, dimensions);
      case 'openai':
      default:
        return new OpenAiEmbeddingAdapter(
          this.configService.get('OPENAI_API_KEY', { infer: true }) ?? '',
          this.configService.get('OPENAI_BASE_URL', { infer: true }),
          model,
          dimensions,
        );
    }
  }
}
