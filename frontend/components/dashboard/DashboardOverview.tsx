'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  CheckCircle2,
  Clock,
  FileText,
  MessageSquare,
  XCircle,
  Zap,
} from 'lucide-react';
import { apiFetch } from '@/lib/api-client';
import { useAuth } from '@/stores/auth-store';
import type { DashboardOverview as OverviewData } from '@/types/api';

export function DashboardOverview() {
  const { token, user } = useAuth();
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    apiFetch<OverviewData>('/analytics/overview', { token })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard'));
  }, [token, user?.tenantId]);

  if (error) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-sm text-rose-300">
          {error}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, idx) => (
          <div key={idx} className="h-28 animate-pulse rounded-xl bg-slate-900" />
        ))}
      </div>
    );
  }

  const cards = [
    { label: 'Total Documents', value: data.documents.total, icon: FileText, color: 'text-indigo-400' },
    { label: 'Completed', value: data.documents.completed, icon: CheckCircle2, color: 'text-emerald-400' },
    { label: 'Processing', value: data.documents.processing, icon: Clock, color: 'text-amber-400' },
    { label: 'Failed', value: data.documents.failed, icon: XCircle, color: 'text-rose-400' },
    { label: 'Conversations', value: data.totalConversations, icon: MessageSquare, color: 'text-cyan-400' },
  ];

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Workspace Overview</h1>
          <p className="text-sm text-slate-400">
            Document ingestion health, conversations, and LLM cache telemetry
          </p>
        </div>
        <div className="flex gap-3">
          <Link
            href="/documents"
            className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            Upload Documents
          </Link>
          <Link
            href="/chat"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Open Chat
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">{card.label}</span>
                <Icon className={`h-4 w-4 ${card.color}`} />
              </div>
              <p className="mt-2 text-2xl font-semibold text-white">{card.value}</p>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-3 flex items-center gap-2 text-sm font-medium text-slate-200">
          <Zap className="h-4 w-4 text-amber-400" />
          <span>Usage &amp; Efficiency Summary</span>
        </div>
        <div className="grid gap-4 text-sm sm:grid-cols-4">
          <div>
            <p className="text-xs text-slate-400">LLM Requests</p>
            <p className="mt-1 font-semibold text-white">{data.usage.llmRequests}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Cache Hits</p>
            <p className="mt-1 font-semibold text-emerald-400">{data.usage.cacheHits}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Input / Output Tokens</p>
            <p className="mt-1 font-semibold text-white">
              {data.usage.inputTokens.toLocaleString()} / {data.usage.outputTokens.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Estimated Cost / Avg Latency</p>
            <p className="mt-1 font-semibold text-white">
              ${data.usage.estimatedCostUsd.toFixed(4)} &middot; {data.usage.avgLatencyMs}ms
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">Recent Documents</h2>
          {data.recentDocuments.length === 0 ? (
            <p className="text-sm text-slate-400">No documents uploaded yet.</p>
          ) : (
            <ul className="space-y-3">
              {data.recentDocuments.map((doc) => (
                <li
                  key={doc.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-200">{doc.title}</p>
                    <p className="text-xs text-slate-500">
                      {(Number(doc.size_bytes) / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-300">
                    {doc.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-4 w-4 text-indigo-400" />
            <h2 className="text-sm font-semibold text-white">Recent Activity</h2>
          </div>
          {data.recentActivity.length === 0 ? (
            <p className="text-sm text-slate-400">No activity recorded yet.</p>
          ) : (
            <ul className="space-y-3">
              {data.recentActivity.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2.5 text-xs"
                >
                  <span className="font-medium text-slate-200">{item.action}</span>
                  <span className="text-slate-500">
                    {new Date(item.created_at).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
