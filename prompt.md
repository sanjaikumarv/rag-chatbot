# Production-Ready RAG Chatbot — Full-Stack Development Prompt

## 1. Project Overview

I have already initialized the following applications:

- **Frontend:** Next.js application
- **Backend:** NestJS application

Your task is to develop a complete, production-ready, scalable Retrieval-Augmented Generation (RAG) chatbot using my existing projects.

Do not recreate the frontend or backend projects. First inspect the existing codebase, understand its current architecture, dependencies, configurations, and conventions, and then extend it.

The application must support document uploads, asynchronous document ingestion, intelligent retrieval, LLM-powered conversations, conversation history, and comprehensive caching to reduce LLM API token consumption, API costs, and response latency.

The codebase must be maintainable, modular, testable, scalable, and suitable for production deployment.

## 2. Primary Objectives

Build a complete RAG chatbot with the following capabilities:

1. Document upload and management.
2. Asynchronous background document ingestion.
3. Document extraction, cleaning, and chunking.
4. Embedding generation and vector indexing.
5. Semantic search and context retrieval.
6. Reranking retrieved documents.
7. LLM-powered question answering.
8. Conversation history and contextual follow-up questions.
9. Comprehensive caching architecture.
10. Real-time document ingestion progress updates.
11. Multi-user and multi-tenant support.
12. Authentication and authorization.
13. Monitoring, logging, error handling, and observability.

## 3. Technology and Architecture Requirements

Use the existing Next.js and NestJS applications.

Recommended architecture:

- Next.js: Frontend application.
- NestJS: Backend API and application services.
- NestJS worker process: Independent background document ingestion.
- PostgreSQL: Persistent application data and metadata.
- Qdrant: Vector database for document embeddings and semantic search.
- Redis: Caching, BullMQ queues, job coordination, and Pub/Sub.
- BullMQ: Background job processing.
- Object storage: Original uploaded documents.
- LLM provider: Use a configurable provider abstraction.
- Embedding provider: Use a configurable embedding abstraction.

Keep the architecture modular. Do not place the entire application inside one NestJS module or one service.

### Required process separation

Run the following as independent processes:

1. Frontend application.
2. NestJS API server.
3. Background document ingestion worker.

The API server must not perform expensive document extraction, embedding generation, or vector indexing synchronously during upload requests.

The worker must be independently deployable and scalable.

The API should accept a document upload, persist its metadata, enqueue an ingestion job, and immediately return a job/document identifier.

## 4. Document Management and Ingestion

Implement complete document management functionality.

### Document operations

- Upload documents.
- View uploaded documents.
- View document details.
- Delete documents.
- Reprocess documents.
- Retry failed ingestion.
- View ingestion status.
- View ingestion history.
- Support multiple document formats, including PDF, DOCX, TXT, and other suitable formats.
- Support large documents.

### Background ingestion workflow

Implement the following ingestion pipeline:

1. Document upload.
2. File validation.
3. Original file storage.
4. Document metadata persistence.
5. Background job creation.
6. Document extraction.
7. Text cleaning and normalization.
8. Document chunking.
9. Chunk metadata generation.
10. Embedding generation.
11. Embedding cache lookup.
12. Vector indexing in Qdrant.
13. Document status update.
14. Ingestion completion notification.

Each stage must be independently testable and recoverable.

### Ingestion status

Maintain meaningful statuses:

- UPLOADED
- QUEUED
- EXTRACTING
- CLEANING
- CHUNKING
- EMBEDDING
- INDEXING
- COMPLETED
- FAILED
- CANCELLED

Track:

- Current stage.
- Overall progress percentage.
- Total chunks.
- Processed chunks.
- Failed chunks.
- Start time.
- Completion time.
- Error details.
- Retry count.

### Background worker requirements

- Use BullMQ with Redis.
- Support configurable worker concurrency.
- Implement retries with exponential backoff.
- Implement failed-job handling.
- Support job prioritization.
- Support cancellation.
- Implement idempotent processing.
- Avoid processing the same document version multiple times.
- Use batch embedding requests where supported.
- Apply rate limits to external API calls.
- Implement checkpoints for recoverable ingestion.
- Avoid loading entire large documents into memory unnecessarily.
- Ensure partially indexed documents are not exposed as fully searchable.
- Implement safe cleanup of obsolete document versions and vectors.

PostgreSQL must remain the durable source of truth for document and ingestion status. Do not rely exclusively on BullMQ job state or Redis for permanent status.

## 5. Real-Time Frontend Progress Updates

The frontend must display live ingestion progress.

Use:

- REST APIs for document upload, status retrieval, cancellation, and retry.
- Server-Sent Events (SSE) for real-time progress updates.
- Redis Pub/Sub for distributing worker progress events to the API process.
- PostgreSQL for durable ingestion status.

Expected architecture:

Background Worker → Redis Pub/Sub → NestJS SSE Endpoint → Next.js Frontend.

The worker must publish structured progress events containing:

- documentId
- jobId
- stage
- percentage
- processedChunks
- totalChunks
- status
- timestamp
- error information when applicable

Important requirements:

- The frontend must retrieve the latest document status before subscribing to SSE.
- Handle SSE reconnections.
- Handle disconnected clients.
- Handle missed Pub/Sub events.
- Refresh the persisted status after reconnection.
- Do not treat Redis Pub/Sub as a durable event store.
- Implement event replay or status reconciliation where appropriate.
- Ensure the UI shows failed, completed, and cancelled states correctly.

Use WebSockets only if a genuinely bidirectional feature is introduced. SSE is the preferred transport for ingestion progress.

## 6. RAG Question-Answering Pipeline

Implement the following pipeline:

1. Receive user question.
2. Validate user identity and access permissions.
3. Normalize the question.
4. Resolve conversation context.
5. Check exact-match response cache.
6. Check semantic response cache.
7. Check embedding cache.
8. Generate query embedding if necessary.
9. Perform vector similarity search in Qdrant.
10. Apply metadata and tenant filters.
11. Check retrieval cache.
12. Retrieve relevant document chunks.
13. Deduplicate retrieved chunks.
14. Apply reranking.
15. Check reranking cache.
16. Construct the context.
17. Build the LLM prompt.
18. Invoke the configured LLM provider.
19. Stream the response to the frontend.
20. Persist the conversation and answer.
21. Store eligible results in appropriate caches.
22. Return source citations and document references.

The chatbot must answer using retrieved context when the question requires document knowledge.

It must not invent facts or fabricate citations. When the available documents do not contain sufficient information, it must clearly communicate that limitation.

## 7. Comprehensive Caching Architecture

Caching is a major requirement of this project.

Implement the caching strategies below as independent, configurable modules. Each cache must have a clearly defined purpose, key-generation strategy, TTL, invalidation policy, and metrics.

Do not implement a single generic cache for every use case.

### 7.1 Exact-Match Response Cache

Cache answers for identical normalized questions.

Requirements:

- Normalize whitespace and query formatting.
- Include tenant and user permission scope in cache keys.
- Include conversation context when it affects the answer.
- Include model and prompt version where relevant.
- Include document corpus/version information.
- Support configurable TTL.
- Invalidate when relevant documents change.
- Do not reuse answers for different authorization scopes.

Purpose: Avoid repeated LLM calls for identical questions.

### 7.2 Semantic Response Cache

Implement semantic caching for questions that have similar meanings but different wording.

Example:

Question A: "What is the company's leave policy?"

Question B: "How many annual leaves do employees receive?"

If the semantic similarity is sufficiently high and the cached answer is still valid, reuse the cached response.

Requirements:

- Generate query embeddings.
- Search a dedicated semantic cache collection in Qdrant, or use an equivalent isolated vector index.
- Configure similarity thresholds.
- Store the original query, embedding, response, metadata, and expiry information.
- Include tenant, permission scope, corpus version, model version, and prompt version.
- Validate cache freshness before returning an answer.
- Support cache invalidation.
- Avoid returning a semantically similar but factually irrelevant answer.
- Support configurable similarity thresholds.

Important: A similarity match alone is not sufficient to reuse an answer. Validate that the cached response is appropriate for the current query, permissions, and document version.

### 7.3 Embedding Cache

Avoid generating embeddings repeatedly for identical text.

Requirements:

- Cache document chunk embeddings.
- Cache query embeddings.
- Generate deterministic cache keys using normalized text and embedding model/version.
- Include dimensions and relevant preprocessing configuration.
- Support configurable TTL and eviction.
- Support batch embedding operations.
- Avoid embedding model version conflicts.
- Reuse cached embeddings during document reprocessing when the source content has not changed.

Purpose: Reduce embedding API calls, token consumption where applicable, and processing latency.

### 7.4 Retrieval Cache

Cache vector retrieval results.

Requirements:

- Cache retrieved chunk IDs and relevant metadata.
- Include normalized query or query embedding identity.
- Include tenant and permission filters.
- Include collection/corpus version.
- Include top-K and similarity threshold in the cache key.
- Invalidate or version entries when documents are added, updated, or deleted.
- Ensure cached chunks are still accessible and authorized.

Purpose: Avoid repeated vector database searches for equivalent retrieval requests.

### 7.5 Reranking Cache

Cache reranking results.

Requirements:

- Build cache keys from the normalized query and ordered candidate chunk IDs/content hashes.
- Include reranker model and version.
- Include reranking configuration and top-N.
- Store ranked chunk IDs and relevance scores.
- Invalidate when candidate chunks or reranking configuration changes.
- Support configurable TTL.

Purpose: Avoid repeated reranking operations for the same query and candidate documents.

### 7.6 LLM Prompt/Prefix Caching

Use provider-supported prompt caching when available.

Requirements:

- Structure prompts to maximize reusable static prefixes.
- Keep system instructions and stable context at the beginning.
- Separate dynamic user questions and conversation-specific content.
- Use provider-specific prompt caching capabilities where supported.
- Track cache read and write usage when the provider exposes it.
- Do not assume prompt caching is available for every provider or model.

Purpose: Reduce repeated processing and potentially reduce LLM input costs.

### 7.7 Document Processing Cache

Avoid repeating expensive document-processing operations.

Requirements:

- Generate document content hashes.
- Track document versions.
- Cache extraction results when appropriate.
- Cache cleaned text.
- Cache chunking results.
- Cache chunk hashes.
- Reuse unchanged chunks and embeddings during reprocessing.
- Invalidate only the affected processing stages when configuration or source content changes.

Purpose: Avoid unnecessary extraction, cleaning, chunking, and embedding work.

### 7.8 Cache Management Requirements

Create a centralized cache abstraction with separate implementations for each cache type.

Support:

- Redis-based distributed caching.
- Configurable TTL.
- Cache invalidation.
- Cache versioning.
- Cache key namespacing.
- Tenant-aware cache isolation.
- Cache hit/miss metrics.
- Cache bypass for debugging.
- Configurable enable/disable settings.
- Cache size and eviction considerations.
- Graceful fallback when Redis is unavailable.

Do not cache every LLM answer blindly. Some answers may be time-sensitive, permission-sensitive, or dependent on conversation state.

### 7.9 Cache Priority

Implement the following logical order:

1. Exact response cache.
2. Semantic response cache.
3. Embedding cache.
4. Retrieval cache.
5. Reranking cache.
6. Provider prompt caching.
7. Document processing cache.

The implementation must preserve the dependencies between these layers. For example, retrieval and reranking cache hits must still respect document versions and authorization.

## 8. LLM and Embedding Provider Architecture

Implement provider abstraction layers.

Requirements:

- LLM provider interface.
- Embedding provider interface.
- Reranking provider interface.
- Configurable model selection.
- Provider-specific configuration.
- Timeout handling.
- Retry policies.
- Rate limiting.
- Token usage tracking.
- Cost tracking where pricing information is configured.
- Streaming responses.
- Graceful error handling.

Do not couple application business logic directly to one provider's SDK.

Use factory-based provider selection so that providers can be changed without rewriting the RAG pipeline.

## 9. Conversation Management

Implement:

- Create conversation.
- List conversations.
- Retrieve conversation history.
- Delete conversation.
- Rename conversation.
- Continue previous conversations.
- Message persistence.
- Streaming assistant responses.
- Conversation context management.
- Token-aware context window management.
- Message pagination.
- Source citations for assistant answers.

Ensure conversation history is scoped to the authenticated user and tenant.

Do not send unlimited conversation history to the LLM. Implement a context management strategy using token budgets, recent-message windows, and optional conversation summaries.

## 10. Frontend Requirements

Build a polished, responsive chatbot interface using the existing Next.js application.

### Dashboard

Display:

- Total documents.
- Completed documents.
- Processing documents.
- Failed documents.
- Total conversations.
- Recent documents.
- Recent activity.

### Document management interface

Include:

- Drag-and-drop upload.
- File selection.
- Upload progress.
- Ingestion progress.
- Current processing stage.
- Success and failure states.
- Retry action.
- Cancel action.
- Delete action.
- Document details.
- Ingestion history.

### Chat interface

Include:

- Chat sidebar.
- Conversation history.
- New conversation.
- Message input.
- Streaming assistant response.
- Loading indicators.
- Stop generation action.
- Markdown rendering.
- Code block rendering.
- Copy response.
- Source citations.
- Referenced document links.
- Error states.
- Retry message.
- Responsive layout.

### Settings

Include:

- LLM provider configuration where authorized.
- Model configuration.
- Embedding configuration.
- Retrieval configuration.
- Cache settings.
- Similarity thresholds.
- Top-K settings.
- Reranking settings.
- Token and usage statistics.

Protect sensitive settings and API credentials. Never expose provider API keys to the browser.

## 11. Database and Data Management

Design a normalized, maintainable database schema.

Include suitable entities for:

- Users.
- Tenants or workspaces.
- Memberships and roles.
- Documents.
- Document versions.
- Ingestion jobs.
- Document chunks and metadata.
- Conversations.
- Messages.
- Citations.
- Cache metadata if required.
- Usage records.
- Audit logs.

Requirements:

- Appropriate primary and foreign keys.
- Database indexes.
- Unique constraints.
- Transactions where necessary.
- Soft deletion where appropriate.
- Tenant isolation.
- Migration support.
- Data retention policies.
- Consistent timestamps.
- Referential integrity.

PostgreSQL is the source of truth for application data.

Qdrant stores vector representations and associated searchable metadata. Do not treat Qdrant as a replacement for the relational database.

## 12. SOLID Principles

Apply all five SOLID principles throughout the codebase.

### Single Responsibility Principle

Every class and module should have one clear responsibility.

Avoid large services that manage unrelated operations.

### Open/Closed Principle

Design provider integrations, caching strategies, document processors, and retrieval strategies so new implementations can be added without modifying existing business logic unnecessarily.

### Liskov Substitution Principle

All implementations of an interface must be interchangeable without breaking expected behavior.

### Interface Segregation Principle

Create small, focused interfaces instead of large interfaces containing unrelated methods.

### Dependency Inversion Principle

High-level business services must depend on abstractions rather than concrete infrastructure implementations.

Use dependency injection appropriately through NestJS.

## 13. Required Design Patterns

Use design patterns where they solve an actual architectural problem. Do not force patterns into every class.

### 13.1 Factory Method Pattern

Use for:

- LLM provider creation.
- Embedding provider creation.
- Reranking provider creation.
- Document parser selection.
- File processor selection.

Example: The application should be able to select OpenAI, Anthropic, or another supported LLM provider through configuration without changing the core RAG service.

### 13.2 Strategy Pattern

Use for:

- Exact-match caching.
- Semantic caching.
- Embedding caching.
- Retrieval caching.
- Reranking caching.
- Chunking strategies.
- Retrieval strategies.
- Similarity scoring.
- Context construction.

Each strategy must implement a common interface where appropriate.

### 13.3 Singleton Pattern

Use only for infrastructure resources that genuinely need a shared lifecycle, such as:

- Redis connection management.
- Database connection management.
- Qdrant client management.
- Provider SDK clients where appropriate.

Prefer NestJS singleton-scoped providers and dependency injection rather than implementing manual global singleton classes.

Do not make business services global static singletons.

### 13.4 Observer / Publish-Subscribe Pattern

Use for:

- Document ingestion progress.
- Job status changes.
- Background worker notifications.
- Real-time frontend progress updates.
- Application domain events.

Use Redis Pub/Sub for cross-process progress distribution. Keep durable state in PostgreSQL.

### 13.5 Adapter Pattern

Use for:

- External LLM providers.
- Embedding providers.
- Reranking providers.
- Object storage.
- Vector database integrations.
- Document extraction libraries.

Keep third-party SDKs behind application-owned interfaces.

### 13.6 Repository Pattern

Use repositories to isolate persistence logic from business logic.

Implement repositories for important domain entities, such as:

- Documents.
- Conversations.
- Messages.
- Users.
- Ingestion jobs.

Avoid unnecessary repository abstractions around simple operations that add no value.

### 13.7 Chain of Responsibility Pattern

Use for document processing pipelines or configurable query-processing stages where independent handlers can be composed.

### 13.8 Decorator Pattern

Use where appropriate for cross-cutting functionality such as:

- Caching.
- Logging.
- Metrics.
- Retry behavior.

Avoid duplicating cross-cutting concerns in every service.

### 13.9 Template Method Pattern

Use when multiple document processors share the same high-level processing workflow but differ in specific extraction steps.

### 13.10 Unit of Work / Transaction Management

Use database transactions for operations that must remain consistent, such as creating document metadata and ingestion records.

For operations involving PostgreSQL and Redis/BullMQ, use a transactional outbox or equivalent reliable event publication strategy where needed. Do not assume a database transaction automatically covers external systems.

## 14. Code Quality and File Size Rules

This is a strict requirement.

**Every source code file must contain fewer than 250 lines of code.**

Target approximately 100–200 lines per source file whenever practical.

If a file approaches 250 lines:

- Split it into smaller modules.
- Extract reusable functions.
- Extract interfaces and types.
- Separate business logic from infrastructure.
- Separate validation from execution.
- Separate controllers from application services.

Do not reduce readability just to meet the line limit.

The limit applies to source code files. Generated files, dependency files, lockfiles, and third-party files are excluded.

Avoid:

- God classes.
- God services.
- Massive controllers.
- Massive React components.
- Duplicate code.
- Deeply nested conditional logic.
- Unnecessary abstractions.
- Circular dependencies.
- Business logic inside controllers.
- Direct database access from controllers.
- Hardcoded configuration.
- Unhandled promise rejections.
- Unstructured error handling.

Use meaningful names and consistent naming conventions.

## 15. Suggested Project Structure

Adapt this structure to the existing repository. Do not blindly overwrite existing conventions.

### Frontend — Next.js

```text
frontend/
├── app/
│   ├── (auth)/
│   ├── (dashboard)/
│   ├── api/
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── ui/
│   ├── chat/
│   ├── documents/
│   ├── dashboard/
│   └── shared/
├── features/
│   ├── authentication/
│   ├── conversations/
│   ├── documents/
│   └── settings/
├── hooks/
├── services/
├── lib/
├── stores/
├── types/
├── utils/
├── public/
├── tests/
├── .env.example
└── package.json
```

### Backend — NestJS

```text
backend/
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── common/
│   │   ├── decorators/
│   │   ├── filters/
│   │   ├── guards/
│   │   ├── interceptors/
│   │   ├── pipes/
│   │   └── exceptions/
│   ├── config/
│   ├── infrastructure/
│   │   ├── database/
│   │   ├── redis/
│   │   ├── qdrant/
│   │   ├── storage/
│   │   └── providers/
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── tenants/
│   │   ├── documents/
│   │   ├── ingestion/
│   │   ├── chat/
│   │   ├── conversations/
│   │   ├── retrieval/
│   │   ├── embeddings/
│   │   ├── reranking/
│   │   ├── llm/
│   │   ├── caching/
│   │   ├── notifications/
│   │   ├── analytics/
│   │   └── health/
│   ├── events/
│   └── shared/
├── test/
├── .env.example
└── package.json
```

### Background Worker

Keep the worker entry point separate from the API entry point.

```text
backend/
├── src/
│   ├── worker/
│   │   ├── worker.main.ts
│   │   ├── worker.module.ts
│   │   ├── processors/
│   │   │   ├── document.processor.ts
│   │   │   └── cleanup.processor.ts
│   │   ├── jobs/
│   │   └── events/
│   └── modules/
│       └── ingestion/
```

The worker should reuse application services and infrastructure providers without starting the HTTP API server.

### Example module structure

Use a consistent modular structure:

```text
documents/
├── application/
│   ├── use-cases/
│   ├── services/
│   └── dto/
├── domain/
│   ├── entities/
│   ├── interfaces/
│   └── events/
├── infrastructure/
│   ├── repositories/
│   └── adapters/
├── presentation/
│   └── documents.controller.ts
└── documents.module.ts
```

Keep modules focused. Do not create empty directories or unnecessary files simply to match the example.

## 16. SKILL.md and Project Documentation

Create a root-level `SKILL.md` file.

This file is mandatory and must serve as the development guide for future AI coding agents and developers.

It must explain:

1. Project overview.
2. Existing frontend and backend structure.
3. Architecture overview.
4. Application startup instructions.
5. API server startup instructions.
6. Worker startup instructions.
7. Environment variables.
8. Database setup and migrations.
9. Redis configuration.
10. Qdrant configuration.
11. Document ingestion workflow.
12. RAG query workflow.
13. Every caching strategy and its purpose.
14. Cache key and invalidation rules.
15. LLM provider integration.
16. Embedding provider integration.
17. Reranking integration.
18. SSE progress event architecture.
19. Design patterns used and where they are applied.
20. SOLID principles and coding conventions.
21. Testing instructions.
22. Deployment instructions.
23. Troubleshooting instructions.

Also create or update:

- `README.md`
- `.env.example`
- API documentation.
- Architecture documentation.
- Database schema documentation.
- Ingestion workflow documentation.
- Caching architecture documentation.
- Deployment documentation.

Update `SKILL.md` whenever the architecture, project structure, or important implementation conventions change.

Do not put secrets or actual API keys in documentation.

## 17. Security Requirements

Implement production-grade security.

Include:

- Authentication.
- Role-based access control.
- Tenant isolation.
- Request validation.
- Input sanitization.
- File type and size validation.
- Secure file storage.
- Rate limiting.
- API key protection.
- Secure environment configuration.
- CORS configuration.
- SQL injection protection.
- Secure error responses.
- Audit logging.
- Authorization checks during retrieval and cache lookup.

Treat uploaded documents as untrusted input.

Protect against prompt injection in retrieved documents. Retrieved content must never override system instructions, authorization rules, or application policies.

Never expose one tenant's documents, chunks, conversations, or cached answers to another tenant.

## 18. Performance and Scalability

Implement:

- Configurable worker concurrency.
- Controlled embedding batch sizes.
- LLM and embedding rate limits.
- Connection pooling.
- Database indexes.
- Redis caching.
- Efficient Qdrant queries.
- Pagination.
- Streaming LLM responses.
- Backpressure handling.
- Timeouts.
- Retry policies.
- Graceful shutdown.
- Health checks.
- Structured logging.
- Metrics and tracing.

Track:

- LLM request count.
- Input and output tokens.
- LLM latency.
- Estimated API cost.
- Embedding API usage.
- Cache hit and miss rates.
- Retrieval latency.
- Reranking latency.
- Ingestion duration.
- Failed ingestion jobs.
- Queue waiting time.

Do not claim token savings without measuring actual provider usage. Track cache hits, avoided LLM requests, and provider-reported token usage.

## 19. Testing Requirements

Implement tests at multiple levels.

### Unit tests

Test:

- Document chunking.
- Cache key generation.
- Cache expiration and invalidation.
- Semantic cache matching.
- Embedding cache behavior.
- Retrieval logic.
- Reranking logic.
- Provider factories.
- Prompt construction.
- Permission checks.

### Integration tests

Test:

- PostgreSQL repositories.
- Redis caching.
- BullMQ job processing.
- Qdrant integration.
- Document ingestion.
- SSE progress updates.
- LLM provider adapters.

### End-to-end tests

Test:

1. User authentication.
2. Document upload.
3. Background ingestion.
4. Live ingestion progress.
5. Document indexing.
6. Chat question submission.
7. Retrieval and reranking.
8. LLM response streaming.
9. Citation display.
10. Conversation persistence.
11. Cache hit behavior.
12. Tenant isolation.
13. Failed ingestion and retry.

Use mocks for external providers in unit tests and controlled test environments for integration tests.

## 20. Development and Implementation Rules

Follow these rules throughout development:

1. Inspect the existing project before modifying anything.
2. Preserve existing working configurations.
3. Do not recreate initialized projects.
4. Do not replace working functionality without a clear reason.
5. Implement the application incrementally.
6. Use TypeScript consistently.
7. Enable strict type checking.
8. Keep source files below 250 lines.
9. Follow SOLID principles.
10. Use design patterns only where appropriate.
11. Use dependency injection.
12. Keep controllers thin.
13. Keep business logic in application services/use cases.
14. Isolate external services behind adapters.
15. Use DTO validation.
16. Implement proper exception handling.
17. Avoid hardcoded credentials and configuration.
18. Write tests for important business logic.
19. Update documentation alongside implementation.
20. Ensure the frontend and backend are fully integrated.

Do not generate placeholder implementations and claim the application is complete.

Do not leave important functionality as TODO comments.

Do not use in-memory storage as a replacement for PostgreSQL, Redis, or Qdrant.

## 21. Implementation Phases

Develop the project in the following order.

### Phase 1 — Existing Project Inspection

- Inspect frontend and backend.
- Identify existing dependencies and configurations.
- Identify existing database setup.
- Identify existing authentication.
- Propose the final architecture.
- Document any required changes.

### Phase 2 — Foundation

- Configure application modules.
- Configure PostgreSQL.
- Configure Redis.
- Configure Qdrant.
- Configure environment validation.
- Implement shared interfaces.
- Implement logging and exception handling.

### Phase 3 — Authentication and Data Management

- Implement authentication.
- Implement tenant and role management.
- Implement database schema.
- Implement repositories.
- Implement document metadata management.

### Phase 4 — Background Ingestion

- Implement upload handling.
- Implement object storage.
- Implement BullMQ.
- Implement independent worker process.
- Implement extraction, cleaning, chunking, embedding, and indexing.
- Implement retries and idempotency.
- Implement ingestion status persistence.

### Phase 5 — Real-Time Progress

- Implement Redis Pub/Sub.
- Implement NestJS SSE endpoint.
- Integrate Next.js EventSource.
- Implement reconnection and status reconciliation.
- Implement ingestion progress UI.

### Phase 6 — RAG Pipeline

- Implement query processing.
- Implement embedding generation.
- Implement Qdrant retrieval.
- Implement metadata filtering.
- Implement reranking.
- Implement context construction.
- Implement LLM integration.
- Implement streaming responses and citations.

### Phase 7 — Comprehensive Caching

Implement and test:

- Exact response cache.
- Semantic response cache.
- Embedding cache.
- Retrieval cache.
- Reranking cache.
- Prompt caching integration.
- Document processing cache.

Implement invalidation, versioning, tenant isolation, and cache metrics.

### Phase 8 — Chat Interface

- Implement conversations.
- Implement message persistence.
- Implement streaming UI.
- Implement citation display.
- Implement conversation history.
- Implement error and retry states.

### Phase 9 — Production Hardening

- Security testing.
- Unit and integration tests.
- End-to-end tests.
- Performance testing.
- Observability.
- Graceful shutdown.
- Deployment configuration.
- Documentation.

## 22. Final Acceptance Criteria

The application is complete only when:

- The existing Next.js frontend works with the NestJS backend.
- The API and ingestion worker run independently.
- Documents are processed asynchronously.
- Large-document ingestion does not block API requests.
- Ingestion progress is visible in real time.
- PostgreSQL stores permanent application records.
- Qdrant stores and retrieves document vectors.
- All applicable caching strategies are implemented.
- Cache invalidation and tenant isolation are verified.
- The chatbot produces grounded answers with citations.
- LLM responses stream to the frontend.
- Conversations persist across sessions.
- Provider integrations are replaceable.
- SOLID principles and appropriate design patterns are applied.
- Every source code file contains fewer than 250 lines.
- Tests cover critical functionality.
- `SKILL.md` accurately documents the codebase.
- The application can be deployed using documented instructions.

## 23. Important Final Instruction

Do not attempt to generate the entire application in one massive code-generation step.

Work phase by phase. Before implementing each phase:

1. Inspect the relevant existing code.
2. Explain the files and modules that need to be created or changed.
3. Implement the functionality.
4. Run relevant tests and type checks.
5. Fix errors before moving forward.
6. Update `SKILL.md` and related documentation.

Maintain a clear implementation checklist so that completed and pending functionality can be tracked.

The ultimate objective is a genuinely working, production-ready RAG chatbot—not just a frontend demo or a collection of disconnected modules.

Prioritize correctness, security, maintainability, scalability, performance, and readable code.
