# SKILL.md — Enterprise RAG Chatbot Development Guide

This guide is the authoritative reference for developers and AI coding agents working on this repository. Update it whenever the architecture, project structure, or conventions change.

---

## 1. Project Overview
A production-ready, multi-tenant Retrieval-Augmented Generation (RAG) chatbot built on top of the existing **Next.js** frontend and **NestJS** backend applications, with an independent **NestJS background ingestion worker**, **PostgreSQL** (durable source of truth), **Qdrant** (vector index + semantic cache), **Redis** (distributed caching, `@nestjs/bullmq` queues, Pub/Sub), and **Factory-based Object Storage** (local disk by default, S3-compatible ready).

---

## 2. Existing Frontend and Backend Structure

### Backend (`backend/`)
- `src/main.ts` — HTTP API entrypoint (`AppModule`, global `/api` prefix, CORS, `@nestjs/observe` instrumentation).
- `src/worker/worker.main.ts` — Headless worker entrypoint (`WorkerModule`, `NestFactory.createApplicationContext`, no HTTP server).
- `src/config/` — Zod environment schema (`env.schema.ts`) and `validateEnv`.
- `src/common/` — Guards (`JwtAuthGuard`, `RolesGuard`), `GlobalExceptionFilter`, `LoggingInterceptor`, `StructuredLogger`, `ZodValidationPipe`, decorators (`@CurrentUser`, `@Roles`, `@Public`).
- `src/shared/interfaces/` — Port interfaces (`StorageProvider`, `LlmProvider`, `EmbeddingProvider`, `RerankerProvider`, `CacheStrategy`, `IngestionProgressEvent`).
- `src/infrastructure/` — Singletons & adapters:
  - `database/` — `DatabaseService` (`pg.Pool` + `withTransaction`), `MigrationRunner`, SQL migrations (`001_core_schema.sql`, `002_rag_and_observability.sql`), `migrate.ts`.
  - `redis/` — `RedisService` (`ioredis`, Pub/Sub publisher/subscriber, BullMQ connection config).
  - `qdrant/` — `QdrantService` (`rag_chunks` + `rag_semantic_cache` collections & payload indexes).
  - `storage/` — `StorageProviderFactory`, `LocalDiskStorageAdapter`, `S3StorageAdapter`.
  - `queue/` — `@nestjs/bullmq` `QueueModule` (`document-ingestion`, `document-cleanup`).
- `src/modules/` — Modular domain services: `auth`, `tenants`, `audit`, `documents`, `ingestion`, `notifications`, `embeddings`, `reranking`, `llm`, `caching`, `retrieval`, `conversations`, `chat`, `analytics`, `health`.

### Frontend (`frontend/`)
- `app/` — Next.js App Router pages: `/` (Dashboard), `/(auth)/login`, `/(auth)/register`, `/documents`, `/chat`, `/chat/[id]`, `/settings`.
- `components/` — Modular UI (`shared/AppShell`, `dashboard/DashboardOverview`, `documents/*`, `chat/*`, `settings/*`).
- `hooks/` — `useDocumentProgressSse.ts` (EventSource + reconciliation), `useChatStream.ts` (streaming SSE chat + AbortController).
- `stores/auth-store.tsx` — `useSyncExternalStore`-backed session persistence & tenant switching.
- `lib/api-client.ts` & `types/api.ts` — Typed REST & XHR progress upload helpers.

---

## 3. Architecture Overview
Three independent runtime processes:
1. **Next.js Frontend** (port `3000`)
2. **NestJS API Server** (port `3001`) — Auth, RBAC, upload intake, SSE progress streaming, RAG query pipeline, conversation persistence, analytics.
3. **NestJS Ingestion Worker** — Consumes `document-ingestion` and `document-cleanup` BullMQ queues asynchronously.

---

## 4. Application Startup Instructions
Start infrastructure services first:
```bash
docker compose up -d
```
Copy `.env.example` to `.env` in `backend/` and `frontend/`, configure API keys, then start all 3 processes in separate terminals (see Sections 5 & 6).

---

## 5. API Server Startup Instructions
```bash
cd backend
pnpm install
pnpm run migrate
pnpm run start:dev
```
Production build: `pnpm run build && pnpm run start:prod`.

---

## 6. Worker Startup Instructions
```bash
cd backend
pnpm run worker:dev
```
Production worker: `pnpm run build && pnpm run worker:prod`.
`WorkerModule` never imports HTTP controllers or starts an Express server.

---

## 7. Environment Variables
See `backend/.env.example`, `frontend/.env.example`, and root `.env.example`.
Key groups:
- **PostgreSQL**: `DATABASE_URL`, `DB_POOL_MAX`
- **Redis**: `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`, `REDIS_DB`
- **Qdrant**: `QDRANT_URL`, `QDRANT_API_KEY`, `QDRANT_CHUNKS_COLLECTION`, `QDRANT_SEMANTIC_CACHE_COLLECTION`
- **Storage**: `STORAGE_PROVIDER` (`local` | `s3`), `STORAGE_LOCAL_DIR`, `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`
- **Auth/Security**: `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGINS`, `UPLOAD_MAX_SIZE_MB`, `RATE_LIMIT_TTL_MS`, `RATE_LIMIT_MAX`
- **Worker**: `WORKER_CONCURRENCY`, `EMBEDDING_BATCH_SIZE`
- **Providers**: `LLM_PROVIDER` (`openai` | `anthropic` | `ollama` | `mock`), `LLM_MODEL`, `EMBEDDING_PROVIDER` (`openai` | `ollama` | `local-deterministic`), `EMBEDDING_MODEL`, `EMBEDDING_DIMENSIONS`, `RERANKER_PROVIDER` (`hybrid-rrf` | `cohere` | `jina`)
- **Caching**: `CACHE_ENABLED`, per-layer `*_TTL_SEC`, `SEMANTIC_CACHE_THRESHOLD`, `PROMPT_VERSION`

---

## 8. Database Setup and Migrations
- SQL migrations live in `backend/src/infrastructure/database/migrations/`.
- `MigrationRunner` runs pending migrations automatically on boot (unless `NODE_ENV=test` or `AUTO_MIGRATE=false`), or manually via `pnpm run migrate`.
- PostgreSQL is the durable source of truth for documents, versions, ingestion jobs, chunks, conversations, messages, citations, usage records, audit logs, and outbox events.

---

## 9. Redis Configuration
- `RedisService` manages an `ioredis` connection (`lazyConnect: true`, retry backoff) for caching and Pub/Sub, plus BullMQ connection config for `@nestjs/bullmq`.
- If Redis becomes unreachable, `RedisCacheStore` degrades gracefully to cache misses without crashing API requests.

---

## 10. Qdrant Configuration
- `QdrantService` ensures two collections exist with payload keyword indexes:
  - `rag_chunks` (indexes: `tenantId`, `documentId`, `versionId`, `status`)
  - `rag_semantic_cache` (indexes: `tenantId`, `permissionScopeHash`, `corpusVersion`, `modelVersion`, `promptVersion`)

---

## 11. Document Ingestion Workflow
1. Client uploads via `POST /api/documents/upload` → `FileValidatorService` checks extension, MIME, size, and magic bytes.
2. `StorageProvider` (`LocalDiskStorageAdapter` or `S3StorageAdapter`) stores original file.
3. PostgreSQL transaction inserts `documents`, `document_versions`, `ingestion_jobs`, and `outbox_events`.
4. `@nestjs/bullmq` enqueues `ingest-document` (`DOCUMENT_INGESTION_QUEUE`) and returns immediately.
5. `DocumentProcessor` (worker) executes `IngestionPipelineService`:
   - `EXTRACTING` (15%) → `CLEANING` (30%) → `CHUNKING` (45%) → `EMBEDDING` (50%) → `INDEXING` (85%) → `COMPLETED` (100%).
   - Uses `DocumentProcessingCacheStrategy` and `CachedEmbeddingService` (batch Redis lookup).
   - Checks cancellation in PostgreSQL between stages.
   - Upserts vectors to Qdrant and chunks to PostgreSQL before marking `COMPLETED`.
   - Invalidates tenant corpus caches on completion.

---

## 12. RAG Question-Answering Pipeline
Executed in `RagPipelineService` (`POST /api/chat/stream` and `/api/chat/ask`):
1. Normalize query & load/create conversation + token-budgeted history (`ConversationsService`).
2. Check **Exact-Match Response Cache** (Redis).
3. Embed query via **Embedding Cache** + `EmbeddingProviderFactory`.
4. Check **Semantic Response Cache** (Qdrant `rag_semantic_cache` + expiry & tenant/corpus/model checks).
5. Run **Retrieval** (`RetrievalCacheStrategy` → Qdrant `rag_chunks` filtered by `tenantId` & `ACTIVE` → PostgreSQL active-chunk verification → hash deduplication).
6. Run **Reranking** (`RerankingCacheStrategy` → `RerankerProviderFactory`).
7. Build prompt with `PromptPrefixBuilder` (**Prompt/Prefix Caching** static system block + untrusted `<retrieved_document_chunk>` XML delimiters).
8. Stream LLM response via `LlmProviderFactory`, persist message & citations, record `UsageTrackerService`, and write eligible responses to Exact/Semantic caches.

---

## 13. Caching Strategies & Purpose
1. `ExactResponseCacheStrategy` (Redis) — Instant replay for identical normalized queries within identical tenant/permission/corpus/context scope.
2. `SemanticResponseCacheStrategy` (Qdrant) — Reuses valid, unexpired answers for paraphrased single-turn queries exceeding `SEMANTIC_CACHE_THRESHOLD`.
3. `EmbeddingCacheStrategy` (Redis) — Avoids duplicate embedding API calls for queries and unchanged document chunks.
4. `RetrievalCacheStrategy` (Redis) — Caches vector search candidates; re-verifies active DB chunks on hit.
5. `RerankingCacheStrategy` (Redis) — Caches reranked scores for identical query + ordered candidate hashes.
6. `PromptPrefixBuilder` — Places static instructions first with `cacheControl: 'ephemeral'` for OpenAI/Anthropic prefix caching.
7. `DocumentProcessingCacheStrategy` (Redis) — Caches extracted text, cleaned text, and chunk arrays by `contentHash` + config version.

---

## 14. Cache Key & Invalidation Rules
- All keys include `tenantId`, `corpusVersion`, `permissionScopeHash`, `model`, and `promptVersion` where applicable.
- On document completion or deletion, `CacheInvalidationService.invalidateTenantCorpusCaches(tenantId)`:
  1. Atomically increments `tenants.corpus_version` in PostgreSQL.
  2. Purges `rag:cache:exact:<tenantId>:*`, `rag:cache:ret:<tenantId>:*`, `rag:cache:rerank:<tenantId>:*` in Redis.
  3. Deletes tenant points in Qdrant `rag_semantic_cache`.

---

## 15–17. Provider Integrations (LLM, Embeddings, Reranking)
- **LLM (`LlmProviderFactory`)**: `OpenAiLlmAdapter`, `AnthropicLlmAdapter`, `OllamaLlmAdapter`, `MockLlmAdapter`.
- **Embeddings (`EmbeddingProviderFactory`)**: `OpenAiEmbeddingAdapter`, `OllamaEmbeddingAdapter`, `DeterministicEmbeddingAdapter`.
- **Reranking (`RerankerProviderFactory`)**: `HybridRrfRerankerAdapter` (default local BM25+vector fusion), `CohereRerankerAdapter`, `JinaRerankerAdapter`.

---

## 18. SSE Progress Event Architecture
`DocumentProcessor` → `IngestionEventsPublisher` → Redis Pub/Sub (`rag:ingestion:progress:<tenantId>`) → `NotificationsController` (`GET /api/events/documents`) → `useDocumentProgressSse` (`EventSource`).
- On connect/reconnect, the backend emits a fresh PostgreSQL snapshot of active jobs and the frontend calls `loadDocuments()` to reconcile any missed Pub/Sub messages.

---

## 19. Design Patterns Used
- **Factory Method**: `LlmProviderFactory`, `EmbeddingProviderFactory`, `RerankerProviderFactory`, `StorageProviderFactory`, `DocumentExtractorFactory`.
- **Adapter**: External LLM, Embedding, Reranker, S3/Local Storage, Qdrant, and PDF/DOCX adapters behind ports.
- **Strategy**: 7 cache strategies (`CacheStrategy`), `ChunkingStrategy` (`RecursiveChunkingStrategy`).
- **Template Method**: `BaseDocumentExtractor` → `PdfDocumentExtractor`, `DocxDocumentExtractor`, `TextDocumentExtractor`.
- **Singleton**: NestJS DI-managed `DatabaseService`, `RedisService`, `QdrantService`.
- **Observer / Pub-Sub**: `IngestionEventsPublisher` + Redis Pub/Sub + SSE.
- **Repository**: `DocumentsRepository`, `DocumentChunksRepository`, `IngestionJobsRepository`, `ConversationsRepository`, `AuthRepository`, `TenantsRepository`, `AuditRepository`.
- **Unit of Work / Outbox**: `DatabaseService.withTransaction` + `outbox_events` table on document upload.
- **Decorator**: `CachedEmbeddingService` decorating `EmbeddingProvider` with cache lookup and usage tracking.

---

## 20. SOLID Principles & Code Quality Rules
- **Strict `< 250` lines per source file** across all `.ts` and `.tsx` files.
- Pure ESM in backend (`"type": "module"`, `.js` extensions on relative imports).
- Strict TypeScript (`strict: true`), Zod validation via `ZodValidationPipe`, thin controllers, zero secrets in frontend/docs.

---

## 21. Testing Instructions
```bash
# Backend unit tests
cd backend && .\node_modules\.bin\vitest run

# Backend E2E tests (run in normal terminal allowing loopback sockets)
cd backend && .\node_modules\.bin\vitest run --config ./vitest.config.e2e.ts

# Backend lint & typecheck
cd backend && .\node_modules\.bin\oxlint --type-aware src/ test/ && .\node_modules\.bin\tsc --noEmit

# Frontend lint & typecheck
cd frontend && .\node_modules\.bin\tsc --noEmit && npm run lint
```

---

## 22. Deployment Instructions
See `docs/deployment.md` and `docker-compose.yml` for PostgreSQL, Redis, Qdrant, API server (`node dist/main.js`), Worker (`node dist/worker/worker.main.js`), and Next.js (`npm run build && npm run start`).

---

## 23. Troubleshooting
- **Pnpm sandbox error**: Run `pnpm` package installs from your host shell; use `.\node_modules\.bin\vitest` in restricted sandboxes.
- **Qdrant collection dimension mismatch**: Ensure `EMBEDDING_DIMENSIONS` matches the active embedding model before creating collections.
- **SSE disconnected**: Ensure JWT is valid; `NotificationsController` supports `?token=<jwt>` for `EventSource`.
