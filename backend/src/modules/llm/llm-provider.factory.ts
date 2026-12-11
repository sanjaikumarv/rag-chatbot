import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import type { LlmProvider } from '../../shared/interfaces/llm.interface.js';
import { AnthropicLlmAdapter } from './adapters/anthropic-llm.adapter.js';
import { MockLlmAdapter } from './adapters/mock-llm.adapter.js';
import { OllamaLlmAdapter } from './adapters/ollama-llm.adapter.js';
import { OpenAiLlmAdapter } from './adapters/openai-llm.adapter.js';

@Injectable()
export class LlmProviderFactory {
  constructor(private readonly configService: ConfigService<AppEnv, true>) {}

  create(overrideProvider?: string, overrideModel?: string): LlmProvider {
    const provider = overrideProvider ?? this.configService.get('LLM_PROVIDER', { infer: true });
    const model = overrideModel ?? this.configService.get('LLM_MODEL', { infer: true });
    const timeoutMs = this.configService.get('LLM_TIMEOUT_MS', { infer: true });

    switch (provider) {
      case 'anthropic':
        return new AnthropicLlmAdapter(
          this.configService.get('ANTHROPIC_API_KEY', { infer: true }) ?? '',
          this.configService.get('ANTHROPIC_BASE_URL', { infer: true }),
          model,
          timeoutMs,
        );
      case 'ollama':
        return new OllamaLlmAdapter(
          this.configService.get('OLLAMA_BASE_URL', { infer: true }),
          model,
          timeoutMs,
        );
      case 'mock':
        return new MockLlmAdapter();
      case 'openai':
      default:
        return new OpenAiLlmAdapter(
          this.configService.get('OPENAI_API_KEY', { infer: true }) ?? '',
          this.configService.get('OPENAI_BASE_URL', { infer: true }),
          model,
          timeoutMs,
        );
    }
  }
}
