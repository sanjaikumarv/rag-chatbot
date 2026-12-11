# Architecture Documentation

## Runtime Topology
The system runs as three decoupled processes sharing PostgreSQL, Redis, Qdrant, and Object Storage:

```text
Next.js Frontend (port 3000)
   │  REST + SSE (Chat Stream & Document Ingestion Progress)
   ▼
NestJS API Server (port 3001, AppModule)
   ├─► PostgreSQL (Durable state, outbox, conversations, usage, audit)
   ├─► Redis (7-layer caches, Pub/Sub subscriber, BullMQ producer)
   ├─► Qdrant (rag_chunks + rag_semantic_cache)
   └─► StorageProviderFactory (LocalDiskStorageAdapter | S3StorageAdapter)

NestJS Background Worker (WorkerModule, headless)
   ├─► @nestjs/bullmq DocumentProcessor + CleanupProcessor
   ├─► Redis (Embedding/DocProc caches, Pub/Sub publisher)
   ├─► Qdrant (Batch vector upserts & obsolete vector deletion)
   └─► PostgreSQL (Job progress, checkpoints, indexed chunks)
```

## Process Separation
- `AppModule` never imports `@Processor` workers; it only produces jobs onto BullMQ queues.
- `WorkerModule` boots via `NestFactory.createApplicationContext` without starting Express or HTTP controllers.
- `LocalDiskStorageAdapter` is the default storage provider (`STORAGE_PROVIDER=local`); switching `STORAGE_PROVIDER=s3` enables `S3StorageAdapter` via `StorageProviderFactory` without code changes.
