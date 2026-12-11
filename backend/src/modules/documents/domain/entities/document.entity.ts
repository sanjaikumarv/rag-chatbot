import type { IngestionStatus } from '../../../../shared/interfaces/events.interface.js';

export interface DocumentEntity {
  id: string;
  tenant_id: string;
  created_by: string;
  title: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  current_version_id: string | null;
  status: IngestionStatus;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentVersionEntity {
  id: string;
  document_id: string;
  tenant_id: string;
  version_number: number;
  content_hash: string;
  storage_key: string;
  storage_provider: string;
  status: IngestionStatus;
  chunk_count: number;
  created_at: string;
}

export interface IngestionJobEntity {
  id: string;
  document_id: string;
  version_id: string;
  tenant_id: string;
  bullmq_job_id: string | null;
  status: IngestionStatus;
  current_stage: IngestionStatus;
  progress_percentage: number;
  total_chunks: number;
  processed_chunks: number;
  failed_chunks: number;
  checkpoint_data: Record<string, unknown>;
  started_at: string | null;
  completed_at: string | null;
  error_details: { message?: string; code?: string } | null;
  retry_count: number;
  priority: number;
  created_at: string;
  updated_at: string;
}

export interface DocumentChunkEntity {
  id: string;
  document_id: string;
  version_id: string;
  tenant_id: string;
  chunk_index: number;
  content: string;
  content_hash: string;
  token_count: number;
  metadata: Record<string, unknown>;
  qdrant_point_id: string;
  status: string;
  created_at: string;
}
