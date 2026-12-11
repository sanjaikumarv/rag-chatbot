import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import { LocalDiskStorageAdapter } from '../../infrastructure/storage/local-disk-storage.adapter.js';
import { S3StorageAdapter } from '../../infrastructure/storage/s3-storage.adapter.js';
import { StorageProviderFactory } from '../../infrastructure/storage/storage-provider.factory.js';
import { DeterministicEmbeddingAdapter } from '../embeddings/adapters/deterministic-embedding.adapter.js';
import { EmbeddingProviderFactory } from '../embeddings/embedding-provider.factory.js';
import { DocumentExtractorFactory } from '../ingestion/extractors/document-extractor.factory.js';
import { AnthropicLlmAdapter } from '../llm/adapters/anthropic-llm.adapter.js';
import { MockLlmAdapter } from '../llm/adapters/mock-llm.adapter.js';
import { OpenAiLlmAdapter } from '../llm/adapters/openai-llm.adapter.js';
import { LlmProviderFactory } from '../llm/llm-provider.factory.js';
import { HybridRrfRerankerAdapter } from '../reranking/adapters/hybrid-rrf-reranker.adapter.js';
import { RerankerProviderFactory } from '../reranking/reranker-provider.factory.js';

function mockConfig(overrides: Record<string, unknown> = {}) {
  const base: Record<string, unknown> = {
    LLM_PROVIDER: 'openai',
    LLM_MODEL: 'gpt-4o-mini',
    LLM_TIMEOUT_MS: 30000,
    OPENAI_API_KEY: 'sk-test',
    OPENAI_BASE_URL: 'https://api.openai.com/v1',
    ANTHROPIC_API_KEY: 'ant-test',
    ANTHROPIC_BASE_URL: 'https://api.anthropic.com/v1',
    OLLAMA_BASE_URL: 'http://localhost:11434',
    EMBEDDING_PROVIDER: 'local-deterministic',
    EMBEDDING_MODEL: 'det-v1',
    EMBEDDING_DIMENSIONS: 128,
    RERANKER_PROVIDER: 'hybrid-rrf',
    RERANKER_MODEL: 'rrf-v1',
    STORAGE_PROVIDER: 'local',
    STORAGE_LOCAL_DIR: './uploads',
    S3_BUCKET: 'rag-bucket',
    S3_REGION: 'us-east-1',
    S3_FORCE_PATH_STYLE: true,
    ...overrides,
  };
  return { get: (k: string) => base[k] } as unknown as ConfigService<AppEnv, true>;
}

describe('Provider Factories', () => {
  it('selects configured LLM, embedding, reranker, storage, and extractor adapters', () => {
    const llmFactory = new LlmProviderFactory(mockConfig());
    expect(llmFactory.create('openai')).toBeInstanceOf(OpenAiLlmAdapter);
    expect(llmFactory.create('anthropic')).toBeInstanceOf(AnthropicLlmAdapter);
    expect(llmFactory.create('mock')).toBeInstanceOf(MockLlmAdapter);

    const embFactory = new EmbeddingProviderFactory(mockConfig());
    expect(embFactory.create()).toBeInstanceOf(DeterministicEmbeddingAdapter);

    const rerankFactory = new RerankerProviderFactory(mockConfig());
    expect(rerankFactory.create()).toBeInstanceOf(HybridRrfRerankerAdapter);

    const localStorage = new StorageProviderFactory(mockConfig({ STORAGE_PROVIDER: 'local' })).create();
    expect(localStorage).toBeInstanceOf(LocalDiskStorageAdapter);

    const s3Storage = new StorageProviderFactory(mockConfig({ STORAGE_PROVIDER: 's3' })).create();
    expect(s3Storage).toBeInstanceOf(S3StorageAdapter);

    const extractorFactory = new DocumentExtractorFactory();
    expect(extractorFactory.create('application/pdf', 'a.pdf').supportedMimeTypes).toContain(
      'application/pdf',
    );
    expect(extractorFactory.create('text/plain', 'notes.md').supportedMimeTypes).toContain(
      'text/markdown',
    );
  });
});
