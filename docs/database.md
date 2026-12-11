# Database Schema Documentation

PostgreSQL is the durable source of truth. Migrations live in `backend/src/infrastructure/database/migrations/`.

## Core Tables (`001_core_schema.sql`)
- `users`: `id`, `email` (unique), `password_hash` (`scrypt`), `name`, timestamps.
- `tenants`: `id`, `name`, `slug` (unique), `corpus_version` (monotonically incremented on corpus changes), timestamps.
- `memberships`: `user_id`, `tenant_id`, `role` (`OWNER | ADMIN | MEMBER | VIEWER`), unique `(user_id, tenant_id)`.
- `tenant_settings`: Per-tenant LLM/embedding/reranker/retrieval/cache settings.
- `documents`: Tenant-scoped documents with soft delete (`deleted_at`), `current_version_id`, `status`.
- `document_versions`: Versioned `content_hash`, `storage_key`, `storage_provider`, `chunk_count`.
- `ingestion_jobs`: Durable status (`UPLOADED`..`COMPLETED`/`FAILED`/`CANCELLED`), `current_stage`, `progress_percentage`, `total_chunks`, `processed_chunks`, `failed_chunks`, `checkpoint_data` JSONB, `error_details` JSONB, `retry_count`, `priority`.
- `document_chunks`: Indexed chunks with `content_hash`, `token_count`, `qdrant_point_id`, `status`.

## RAG & Observability Tables (`002_rag_and_observability.sql`)
- `conversations`: User & tenant-scoped chats with optional `summary` and soft delete.
- `messages`: Persisted turns with `token_count`, `cache_hit_type`, `provider`, `model`, `latency_ms`, `estimated_cost_usd`.
- `citations`: Linked `message_id`, `document_id`, `chunk_id`, `score`, `snippet`, `rank`.
- `usage_records`: Token, cost, latency, and cache-hit telemetry per operation (`llm | embedding | rerank`).
- `audit_logs`: Tenant-scoped security & mutation audit trail.
- `outbox_events`: Transactional outbox rows written atomically with document uploads.
