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

export type IngestionStage = IngestionStatus;

export interface IngestionProgressEvent {
  tenantId: string;
  documentId: string;
  versionId: string;
  jobId: string;
  stage: IngestionStage;
  status: IngestionStatus;
  percentage: number;
  processedChunks: number;
  totalChunks: number;
  failedChunks: number;
  timestamp: string;
  errorMessage?: string;
}

export const INGESTION_PROGRESS_CHANNEL_PREFIX = 'rag:ingestion:progress:';

export function getIngestionProgressChannel(tenantId: string): string {
  return `${INGESTION_PROGRESS_CHANNEL_PREFIX}${tenantId}`;
}
