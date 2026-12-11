'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api-client';
import { useAuth } from '@/stores/auth-store';
import type { CacheMetricsSnapshot, TenantSettings } from '@/types/api';
import { CacheTelemetryTable } from './CacheTelemetryTable';

export function SettingsView() {
  const { token, user } = useAuth();
  const [settings, setSettings] = useState<TenantSettings | null>(null);
  const [cacheMetrics, setCacheMetrics] = useState<CacheMetricsSnapshot | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const canEdit = user?.role === 'OWNER' || user?.role === 'ADMIN';

  useEffect(() => {
    if (!token) return;
    void Promise.all([
      apiFetch<TenantSettings>('/tenants/settings', { token }),
      apiFetch<CacheMetricsSnapshot>('/analytics/cache', { token }),
    ]).then(([s, c]) => {
      setSettings(s);
      setCacheMetrics(c);
    });
  }, [token, user?.tenantId]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!token || !settings || !canEdit) return;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await apiFetch<TenantSettings>('/tenants/settings', {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          llm_provider: settings.llm_provider,
          llm_model: settings.llm_model,
          embedding_provider: settings.embedding_provider,
          embedding_model: settings.embedding_model,
          reranker_provider: settings.reranker_provider,
          top_k: Number(settings.top_k),
          similarity_threshold: Number(settings.similarity_threshold),
          rerank_top_n: Number(settings.rerank_top_n),
          cache_enabled: settings.cache_enabled,
          semantic_cache_threshold: Number(settings.semantic_cache_threshold),
          exact_cache_ttl_sec: Number(settings.exact_cache_ttl_sec),
          semantic_cache_ttl_sec: Number(settings.semantic_cache_ttl_sec),
        }),
      });
      setSettings(updated);
      setFeedback('Settings saved.');
    } catch (err) {
      setFeedback(err instanceof ApiError ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return <div className="p-6 text-sm text-slate-400">Loading settings...</div>;
  }

  return (
    <div className="max-w-4xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">RAG &amp; Cache Settings</h1>
        <p className="text-sm text-slate-400">
          Configure providers, retrieval thresholds, and multi-layer caching. API keys stay on the server.
        </p>
      </div>

      {!canEdit && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-300">
          Read-only view: OWNER or ADMIN role is required to modify workspace settings.
        </div>
      )}

      {feedback && (
        <div className="rounded-lg border border-indigo-500/40 bg-indigo-950/40 px-4 py-2.5 text-xs text-indigo-200">
          {feedback}
        </div>
      )}

      <form
        onSubmit={(e) => void handleSave(e)}
        className="space-y-5 rounded-xl border border-slate-800 bg-slate-900/70 p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-slate-400">LLM Provider</label>
            <select
              disabled={!canEdit}
              value={settings.llm_provider}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  llm_provider: e.target.value as TenantSettings['llm_provider'],
                })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic</option>
              <option value="ollama">Ollama</option>
              <option value="mock">Mock (Test)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">LLM Model</label>
            <input
              disabled={!canEdit}
              value={settings.llm_model}
              onChange={(e) => setSettings({ ...settings, llm_model: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Embedding Provider</label>
            <select
              disabled={!canEdit}
              value={settings.embedding_provider}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  embedding_provider: e.target.value as TenantSettings['embedding_provider'],
                })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="openai">OpenAI</option>
              <option value="ollama">Ollama</option>
              <option value="local-deterministic">Local Deterministic</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Reranker Provider</label>
            <select
              disabled={!canEdit}
              value={settings.reranker_provider}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  reranker_provider: e.target.value as TenantSettings['reranker_provider'],
                })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            >
              <option value="hybrid-rrf">Hybrid BM25+Vector RRF</option>
              <option value="cohere">Cohere</option>
              <option value="jina">Jina</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Top-K Retrieval</label>
            <input
              type="number"
              min={1}
              max={50}
              disabled={!canEdit}
              value={settings.top_k}
              onChange={(e) => setSettings({ ...settings, top_k: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Rerank Top-N</label>
            <input
              type="number"
              min={1}
              max={25}
              disabled={!canEdit}
              value={settings.rerank_top_n}
              onChange={(e) => setSettings({ ...settings, rerank_top_n: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Similarity Threshold (0-1)</label>
            <input
              type="number"
              step="0.05"
              min={0}
              max={1}
              disabled={!canEdit}
              value={settings.similarity_threshold}
              onChange={(e) =>
                setSettings({ ...settings, similarity_threshold: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Semantic Cache Threshold (0.5-1)
            </label>
            <input
              type="number"
              step="0.01"
              min={0.5}
              max={1}
              disabled={!canEdit}
              value={settings.semantic_cache_threshold}
              onChange={(e) =>
                setSettings({ ...settings, semantic_cache_threshold: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-200">
          <input
            type="checkbox"
            disabled={!canEdit}
            checked={settings.cache_enabled}
            onChange={(e) => setSettings({ ...settings, cache_enabled: e.target.checked })}
            className="h-4 w-4 rounded border-slate-700 bg-slate-950"
          />
          Enable multi-layer RAG caching
        </label>

        {canEdit && (
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        )}
      </form>

      {cacheMetrics && <CacheTelemetryTable cacheMetrics={cacheMetrics} />}
    </div>
  );
}
