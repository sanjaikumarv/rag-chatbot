'use client';

import type { CacheMetricsSnapshot } from '@/types/api';

export function CacheTelemetryTable({ cacheMetrics }: { cacheMetrics: CacheMetricsSnapshot }) {
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-white">7-Layer Cache Telemetry</h2>
        <span className="text-xs text-slate-400">
          Redis: {cacheMetrics.redisAvailable ? 'Connected' : 'Fallback'}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="py-2">Layer</th>
              <th className="py-2">Hits</th>
              <th className="py-2">Misses</th>
              <th className="py-2">Writes</th>
              <th className="py-2">Hit Rate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 text-slate-200">
            {cacheMetrics.layers.map((layer) => (
              <tr key={layer.layer}>
                <td className="py-2 font-mono">{layer.layer}</td>
                <td className="py-2 text-emerald-400">{layer.hits}</td>
                <td className="py-2">{layer.misses}</td>
                <td className="py-2">{layer.writes}</td>
                <td className="py-2">{(layer.hitRate * 100).toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
