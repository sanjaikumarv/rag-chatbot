import { z } from 'zod';

const optionalString = z
  .string()
  .optional()
  .transform((value) => (value && value.trim().length > 0 ? value.trim() : undefined));

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),

  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://rag_user:rag_password@localhost:5432/rag_chatbot'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(20),

  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().int().min(1).max(65535).default(6379),
  REDIS_PASSWORD: optionalString,
  REDIS_DB: z.coerce.number().int().min(0).max(15).default(0),

  QDRANT_URL: z.string().default('http://localhost:6333'),
  QDRANT_API_KEY: optionalString,
  QDRANT_CHUNKS_COLLECTION: z.string().default('rag_chunks'),
  QDRANT_SEMANTIC_CACHE_COLLECTION: z.string().default('rag_semantic_cache'),

  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_DIR: z.string().default('./uploads'),
  S3_BUCKET: optionalString,
  S3_REGION: z.string().default('us-east-1'),
  S3_ENDPOINT: optionalString,
  S3_ACCESS_KEY_ID: optionalString,
  S3_SECRET_ACCESS_KEY: optionalString,
  S3_FORCE_PATH_STYLE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  JWT_SECRET: z
    .string()
    .min(16)
    .default('dev-only-jwt-secret-change-in-production-32chars'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  UPLOAD_MAX_SIZE_MB: z.coerce.number().int().min(1).max(200).default(25),
  RATE_LIMIT_TTL_MS: z.coerce.number().int().min(1000).default(60000),
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),

  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(64).default(4),
  EMBEDDING_BATCH_SIZE: z.coerce.number().int().min(1).max(256).default(32),

  LLM_PROVIDER: z.enum(['openai', 'anthropic', 'ollama', 'mock']).default('openai'),
  LLM_MODEL: z.string().default('gpt-4o-mini'),
  LLM_TIMEOUT_MS: z.coerce.number().int().min(1000).default(45000),
  LLM_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  OPENAI_API_KEY: optionalString,
  OPENAI_BASE_URL: z.string().default('https://api.openai.com/v1'),
  ANTHROPIC_API_KEY: optionalString,
  ANTHROPIC_BASE_URL: z.string().default('https://api.anthropic.com/v1'),
  OLLAMA_BASE_URL: z.string().default('http://localhost:11434'),

  EMBEDDING_PROVIDER: z.enum(['openai', 'ollama', 'local-deterministic']).default('openai'),
  EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().min(64).max(4096).default(1536),

  RERANKER_PROVIDER: z.enum(['hybrid-rrf', 'cohere', 'jina']).default('hybrid-rrf'),
  RERANKER_MODEL: z.string().default('rerank-v3.5'),
  COHERE_API_KEY: optionalString,
  JINA_API_KEY: optionalString,

  CACHE_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  EXACT_CACHE_TTL_SEC: z.coerce.number().int().min(1).default(3600),
  SEMANTIC_CACHE_TTL_SEC: z.coerce.number().int().min(1).default(3600),
  SEMANTIC_CACHE_THRESHOLD: z.coerce.number().min(0.5).max(1).default(0.92),
  EMBEDDING_CACHE_TTL_SEC: z.coerce.number().int().min(1).default(604800),
  RETRIEVAL_CACHE_TTL_SEC: z.coerce.number().int().min(1).default(1800),
  RERANKING_CACHE_TTL_SEC: z.coerce.number().int().min(1).default(1800),
  DOC_PROC_CACHE_TTL_SEC: z.coerce.number().int().min(1).default(86400),
  PROMPT_VERSION: z.string().default('v1'),
});

export type AppEnv = z.infer<typeof envSchema>;
