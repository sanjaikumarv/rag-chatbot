'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import type { DocumentItem, IngestionJobItem } from '@/types/api';

interface DocumentDetailsResponse {
  document: DocumentItem;
  versions: Array<{
    id: string;
    version_number: number;
    content_hash: string;
    chunk_count: number;
    status: string;
    created_at: string;
  }>;
  history: IngestionJobItem[];
}

export function DocumentDetailsDrawer({
  documentId,
  token,
  onClose,
}: {
  documentId: string;
  token: string;
  onClose: () => void;
}) {
  const [details, setDetails] = useState<DocumentDetailsResponse | null>(null);

  useEffect(() => {
    apiFetch<DocumentDetailsResponse>(`/documents/${documentId}`, { token })
      .then(setDetails)
      .catch(() => setDetails(null));
  }, [documentId, token]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-slate-800 bg-slate-900 p-6 overflow-y-auto">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">Document Details &amp; History</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!details ? (
          <p className="text-sm text-slate-400">Loading document details...</p>
        ) : (
          <div className="space-y-6 text-sm">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-1.5">
              <p className="font-semibold text-white">{details.document.title}</p>
              <p className="text-xs text-slate-400">File: {details.document.original_filename}</p>
              <p className="text-xs text-slate-400">MIME: {details.document.mime_type}</p>
              <p className="text-xs text-slate-400">
                Size: {(Number(details.document.size_bytes) / 1024).toFixed(1)} KB
              </p>
              <p className="text-xs text-slate-400">Status: {details.document.status}</p>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Versions
              </h3>
              <div className="space-y-2">
                {details.versions.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs"
                  >
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-200">Version {v.version_number}</span>
                      <span className="text-slate-400">{v.status}</span>
                    </div>
                    <p className="mt-1 truncate text-slate-500">SHA256: {v.content_hash}</p>
                    <p className="text-slate-400">Chunks: {v.chunk_count}</p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Ingestion History
              </h3>
              <div className="space-y-2">
                {details.history.map((job) => (
                  <div
                    key={job.id}
                    className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs space-y-1"
                  >
                    <div className="flex justify-between">
                      <span className="font-medium text-slate-200">{job.status}</span>
                      <span className="text-slate-400">{job.progress_percentage}%</span>
                    </div>
                    <p className="text-slate-400">
                      Stage: {job.current_stage} &middot; Chunks: {job.processed_chunks}/
                      {job.total_chunks} &middot; Retries: {job.retry_count}
                    </p>
                    {job.error_details?.message && (
                      <p className="text-rose-400">Error: {job.error_details.message}</p>
                    )}
                    <p className="text-slate-500">
                      {new Date(job.created_at).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
