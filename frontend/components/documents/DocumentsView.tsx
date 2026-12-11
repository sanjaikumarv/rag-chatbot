'use client';

import { useState } from 'react';
import { Ban, Eye, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { useDocumentProgressSse } from '@/hooks/useDocumentProgressSse';
import { apiFetch } from '@/lib/api-client';
import { useAuth } from '@/stores/auth-store';
import { DocumentDetailsDrawer } from './DocumentDetailsDrawer';
import { UploadDropzone } from './UploadDropzone';

const STATUS_BADGE: Record<string, string> = {
  COMPLETED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  FAILED: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  CANCELLED: 'bg-slate-700/40 text-slate-300 border-slate-600/40',
};

export function DocumentsView() {
  const { token } = useAuth();
  const { docs, sseConnected, loadDocuments } = useDocumentProgressSse(token);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);

  const runAction = async (path: string, method: 'POST' | 'DELETE') => {
    if (!token) return;
    await apiFetch(path, { method, token });
    await loadDocuments();
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Document Library</h1>
          <p className="text-sm text-slate-400">
            Upload, monitor live background ingestion, retry, or reprocess documents
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs ${
            sseConnected
              ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
              : 'border-amber-500/40 bg-amber-950/40 text-amber-300'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${sseConnected ? 'bg-emerald-400' : 'bg-amber-400'}`}
          />
          {sseConnected ? 'Live SSE connected' : 'Reconnecting SSE...'}
        </span>
      </div>

      {token && <UploadDropzone token={token} onUploaded={() => void loadDocuments()} />}

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-800 bg-slate-900 text-xs uppercase text-slate-400">
            <tr>
              <th className="px-4 py-3">Document</th>
              <th className="px-4 py-3">Stage / Status</th>
              <th className="px-4 py-3">Progress</th>
              <th className="px-4 py-3">Chunks</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {docs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                  No documents yet. Upload a PDF, DOCX, TXT, or Markdown file above.
                </td>
              </tr>
            ) : (
              docs.map((doc) => {
                const pct = doc.status === 'COMPLETED' ? 100 : (doc.progress_percentage ?? 0);
                const isProcessing = !['COMPLETED', 'FAILED', 'CANCELLED'].includes(doc.status);
                const badge =
                  STATUS_BADGE[doc.status] ??
                  'bg-indigo-500/15 text-indigo-300 border-indigo-500/30';

                return (
                  <tr key={doc.id} className="hover:bg-slate-900/90">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-200">{doc.title}</p>
                      <p className="text-xs text-slate-500">
                        {doc.original_filename} &middot;{' '}
                        {(Number(doc.size_bytes) / 1024).toFixed(1)} KB
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full border px-2.5 py-0.5 text-xs ${badge}`}>
                        {doc.current_stage ?? doc.status}
                      </span>
                    </td>
                    <td className="w-44 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full transition-all ${
                              doc.status === 'FAILED' ? 'bg-rose-500' : 'bg-indigo-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-xs text-slate-400">{pct}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{doc.chunk_count ?? 0}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          title="Details & History"
                          onClick={() => setSelectedDocId(doc.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {isProcessing && (
                          <button
                            type="button"
                            title="Cancel Ingestion"
                            onClick={() => void runAction(`/documents/${doc.id}/cancel`, 'POST')}
                            className="rounded-lg p-1.5 text-amber-400 hover:bg-slate-800"
                          >
                            <Ban className="h-4 w-4" />
                          </button>
                        )}
                        {(doc.status === 'FAILED' || doc.status === 'CANCELLED') && (
                          <button
                            type="button"
                            title="Retry Ingestion"
                            onClick={() => void runAction(`/documents/${doc.id}/retry`, 'POST')}
                            className="rounded-lg p-1.5 text-emerald-400 hover:bg-slate-800"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        )}
                        {doc.status === 'COMPLETED' && (
                          <button
                            type="button"
                            title="Reprocess"
                            onClick={() => void runAction(`/documents/${doc.id}/reprocess`, 'POST')}
                            className="rounded-lg p-1.5 text-indigo-400 hover:bg-slate-800"
                          >
                            <RefreshCw className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Delete Document"
                          onClick={() => void runAction(`/documents/${doc.id}`, 'DELETE')}
                          className="rounded-lg p-1.5 text-rose-400 hover:bg-slate-800"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {selectedDocId && token && (
        <DocumentDetailsDrawer
          documentId={selectedDocId}
          token={token}
          onClose={() => setSelectedDocId(null)}
        />
      )}
    </div>
  );
}
