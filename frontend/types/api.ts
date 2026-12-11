export type TenantRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';

export interface AuthUser {
  userId: string;
  email: string;
  name: string;
  tenantId: string;
  role: TenantRole;
}

export interface Membership {
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  role: TenantRole;
}

export interface AuthResponse {
  accessToken: string;
  user: AuthUser;
  memberships: Membership[];
}

export type IngestionStatus =
  | 'UPLOADED'
  | 'QUEUED'
  | 'EXTRACTING'
  | 'CLEANING'
  | 'CHUNKING'
  | 'EMBEDDING'
  | 'INDEXING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export interface DocumentItem {
  id: string;
  tenant_id: string;
  title: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  status: IngestionStatus;
  progress_percentage?: number | null;
  current_stage?: IngestionStatus | null;
  chunk_count?: number | null;
  created_at: string;
  updated_at: string;
}

export interface IngestionJobItem {
  id: string;
  document_id: string;
  version_id: string;
  status: IngestionStatus;
  current_stage: IngestionStatus;
  progress_percentage: number;
  total_chunks: number;
  processed_chunks: number;
  failed_chunks: number;
  retry_count: number;
  started_at: string | null;
  completed_at: string | null;
  error_details: { message?: string } | null;
  created_at: string;
  updated_at: string;
}

export interface IngestionProgressEvent {
  tenantId: string;
  documentId: string;
  versionId: string;
  jobId: string;
  stage: IngestionStatus;
  status: IngestionStatus;
  percentage: number;
  processedChunks: number;
  totalChunks: number;
  failedChunks: number;
  timestamp: string;
  errorMessage?: string;
}

export interface CitationItem {
  id?: string;
  documentId?: string;
  document_id?: string;
  documentTitle?: string;
  document_title?: string;
  chunkId?: string;
  chunk_id?: string;
  score: number;
  snippet: string;
  rank: number;
}

export interface ConversationItem {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  cache_hit_type?: string | null;
  provider?: string | null;
  model?: string | null;
  latency_ms?: number | null;
  estimated_cost_usd?: number | null;
  citations?: CitationItem[];
  created_at?: string;
}

export interface TenantSettings {
  tenant_id: string;
  llm_provider: 'openai' | 'anthropic' | 'ollama' | 'mock';
  llm_model: string;
  embedding_provider: 'openai' | 'ollama' | 'local-deterministic';
  embedding_model: string;
  reranker_provider: 'hybrid-rrf' | 'cohere' | 'jina';
  top_k: number;
  similarity_threshold: number;
  rerank_top_n: number;
  cache_enabled: boolean;
  semantic_cache_threshold: number;
  exact_cache_ttl_sec: number;
  semantic_cache_ttl_sec: number;
}

export interface DashboardOverview {
  documents: {
    total: number;
    completed: number;
    processing: number;
    failed: number;
  };
  totalConversations: number;
  recentDocuments: DocumentItem[];
  recentActivity: Array<{
    id: string;
    action: string;
    resource_type: string;
    resource_id: string | null;
    created_at: string;
  }>;
  usage: {
    llmRequests: number;
    cacheHits: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    estimatedCostUsd: number;
    avgLatencyMs: number;
  };
}

export interface CacheMetricsSnapshot {
  enabled: boolean;
  redisAvailable: boolean;
  layers: Array<{
    layer: string;
    hits: number;
    misses: number;
    writes: number;
    errors: number;
    hitRate: number;
  }>;
}
