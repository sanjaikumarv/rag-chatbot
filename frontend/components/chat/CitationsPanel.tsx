'use client';

import Link from 'next/link';
import { FileText } from 'lucide-react';
import type { CitationItem } from '@/types/api';

export function CitationsPanel({ citations }: { citations: CitationItem[] }) {
  if (!citations || citations.length === 0) return null;

  return (
    <div className="mt-3 border-t border-slate-800 pt-3">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
        Sources ({citations.length})
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {citations.map((cit, idx) => {
          const title = cit.documentTitle ?? cit.document_title ?? 'Document';
          return (
            <Link
              key={`${cit.chunkId ?? cit.chunk_id ?? idx}`}
              href="/documents"
              className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-xs transition-colors hover:border-indigo-500/50"
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 truncate font-medium text-indigo-300">
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  [Source {cit.rank}] {title}
                </span>
                <span className="shrink-0 text-[10px] text-slate-500">
                  score {Number(cit.score).toFixed(2)}
                </span>
              </div>
              <p className="line-clamp-2 text-slate-400">{cit.snippet}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
