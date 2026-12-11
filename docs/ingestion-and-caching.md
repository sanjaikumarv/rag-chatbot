# Ingestion & Caching Architecture

## Ingestion Pipeline (`IngestionPipelineService`)
1. **Upload & Validation** (`DocumentsService` + `FileValidatorService`): Validates extension, MIME, size, and PDF/DOCX magic bytes.
2. **Storage & Transaction**: Writes original bytes via `StorageProvider` (`local` or `s3`), inserts `documents`, `document_versions`, `ingestion_jobs`, and `outbox_events` inside one PostgreSQL transaction, then enqueues BullMQ job.
3. **Worker Execution** (`DocumentProcessor`):
   - `EXTRACTING` (15%) via `DocumentExtractorFactory` (`PdfDocumentExtractor`, `DocxDocumentExtractor`, `TextDocumentExtractor`), checked against `DocumentProcessingCacheStrategy`.
   - `CLEANING` (30%) via `TextCleanerService`, cached by `contentHash`.
   - `CHUNKING` (45%) via `RecursiveChunkingStrategy`, cached by `contentHash + strategy`.
   - `EMBEDDING` (50%) via `CachedEmbeddingService` (Redis batch lookup → batch provider calls → Redis write).
   - `INDEXING` (85%) via `IngestionVectorIndexerService` (Qdrant `rag_chunks` upsert + PostgreSQL `document_chunks`).
   - `COMPLETED` (100%) + corpus cache invalidation + SSE event via Redis Pub/Sub.

## 7-Layer Cache Order & Invalidation
1. **Exact Response Cache** (`ExactResponseCacheStrategy` — Redis)
2. **Semantic Response Cache** (`SemanticResponseCacheStrategy` — Qdrant `rag_semantic_cache`)
3. **Embedding Cache** (`EmbeddingCacheStrategy` — Redis)
4. **Retrieval Cache** (`RetrievalCacheStrategy` — Redis, re-verifies active DB chunks)
5. **Reranking Cache** (`RerankingCacheStrategy` — Redis)
6. **Prompt/Prefix Cache** (`PromptPrefixBuilder` — static system prefix + `cacheControl: 'ephemeral'`)
7. **Document Processing Cache** (`DocumentProcessingCacheStrategy` — Redis)

Corpus mutations (completed ingestion or document deletion) increment `tenants.corpus_version`, purge tenant Redis keys (`exact`, `ret`, `rerank`), and delete tenant points in Qdrant `rag_semantic_cache`.
