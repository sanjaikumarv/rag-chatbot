# Enterprise RAG Chatbot

A production-grade, multi-tenant Retrieval-Augmented Generation (RAG) chatbot powered by **Next.js 16**, **NestJS 12**, **@nestjs/bullmq**, **PostgreSQL**, **Redis**, and **Qdrant**.

## Key Capabilities
- **Async Document Ingestion**: Separate NestJS Worker process (`src/worker/worker.main.ts`) supporting PDF, DOCX, TXT, Markdown, CSV, and JSON with checkpoints, cancellation, retries, and version cleanup.
- **Real-Time Progress**: Worker → Redis Pub/Sub → NestJS SSE (`/api/events/documents`) → Next.js `EventSource` with automatic reconnection and status reconciliation.
- **7-Layer Caching**: Exact-match response cache, Qdrant semantic response cache, batch embedding cache, retrieval cache, reranking cache, LLM prompt/prefix caching, and document processing cache.
- **Pluggable Providers & Storage**: Factory-selected adapters for LLMs (OpenAI, Anthropic, Ollama, Mock), Embeddings (OpenAI, Ollama, Local), Rerankers (Hybrid BM25+RRF, Cohere, Jina), and Object Storage (Local Disk default, S3-compatible ready).
- **Security**: JWT auth, tenant isolation, RBAC (`OWNER`, `ADMIN`, `MEMBER`, `VIEWER`), file magic-byte validation, prompt-injection delimiters, rate limiting, and audit logs.

## Quick Start

1. **Start Infrastructure**
   ```bash
   docker compose up -d
   ```

2. **Configure & Run Backend API + Worker**
   ```bash
   cd backend
   cp .env.example .env
   pnpm install
   pnpm run migrate
   pnpm run start:dev
   # In a second terminal:
   pnpm run worker:dev
   ```

3. **Configure & Run Frontend**
   ```bash
   cd frontend
   cp .env.example .env.local
   npm install
   npm run dev
   ```

4. Open `http://localhost:3000`.

## Documentation
- [SKILL.md](./SKILL.md) — Complete engineering & agent guide
- [docs/architecture.md](./docs/architecture.md)
- [docs/api.md](./docs/api.md)
- [docs/database.md](./docs/database.md)
- [docs/ingestion-and-caching.md](./docs/ingestion-and-caching.md)
- [docs/deployment.md](./docs/deployment.md)
