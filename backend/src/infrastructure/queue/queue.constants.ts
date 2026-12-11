export const DOCUMENT_INGESTION_QUEUE = 'document-ingestion';
export const DOCUMENT_CLEANUP_QUEUE = 'document-cleanup';

export interface DocumentIngestionJobData {
  tenantId: string;
  documentId: string;
  versionId: string;
  ingestionJobId: string;
  storageKey: string;
  mimeType: string;
  filename: string;
  contentHash: string;
  reprocess?: boolean;
}

export interface DocumentCleanupJobData {
  tenantId: string;
  documentId: string;
  obsoleteVersionIds: string[];
  obsoleteStorageKeys: string[];
}
