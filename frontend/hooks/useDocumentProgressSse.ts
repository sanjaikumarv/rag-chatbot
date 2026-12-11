'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, getApiBaseUrl } from '@/lib/api-client';
import type { DocumentItem, IngestionProgressEvent } from '@/types/api';

export function useDocumentProgressSse(token: string | null) {
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [sseConnected, setSseConnected] = useState(false);

  const loadDocuments = useCallback(async () => {
    if (!token) return;
    const res = await apiFetch<{ items: DocumentItem[] }>('/documents?limit=50', { token });
    setDocs(res.items);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const connectSse = () => {
      if (cancelled) return;
      const url = `${getApiBaseUrl()}/events/documents?token=${encodeURIComponent(token)}`;
      source = new EventSource(url);

      source.onopen = () => {
        setSseConnected(true);
        void loadDocuments();
      };

      source.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as IngestionProgressEvent;
          if (!payload.documentId) return;
          setDocs((prev) =>
            prev.map((doc) =>
              doc.id === payload.documentId
                ? {
                    ...doc,
                    status: payload.status,
                    current_stage: payload.stage,
                    progress_percentage: payload.percentage,
                  }
                : doc,
            ),
          );
        } catch {
          // ignore heartbeats
        }
      };

      source.onerror = () => {
        setSseConnected(false);
        source?.close();
        if (!cancelled) {
          reconnectTimer = setTimeout(connectSse, 3000);
        }
      };
    };

    apiFetch<{ items: DocumentItem[] }>('/documents?limit=50', { token })
      .then((res) => {
        if (!cancelled) {
          setDocs(res.items);
          connectSse();
        }
      })
      .catch(() => connectSse());

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      source?.close();
    };
  }, [token, loadDocuments]);

  return { docs, sseConnected, loadDocuments };
}
