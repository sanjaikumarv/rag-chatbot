import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../infrastructure/database/database.service.js';

export interface RecordUsageInput {
  tenantId: string;
  userId?: string;
  operation: 'llm' | 'embedding' | 'rerank';
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  estimatedCostUsd: number;
  latencyMs: number;
  cacheHit: boolean;
  cacheLayer?: string;
}

@Injectable()
export class UsageTrackerService {
  constructor(private readonly db: DatabaseService) {}

  async record(input: RecordUsageInput): Promise<void> {
    await this.db.query(
      `INSERT INTO usage_records
       (id, tenant_id, user_id, operation, provider, model, input_tokens, output_tokens,
        cache_read_tokens, cache_write_tokens, estimated_cost_usd, latency_ms, cache_hit, cache_layer)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        randomUUID(),
        input.tenantId,
        input.userId ?? null,
        input.operation,
        input.provider,
        input.model,
        input.inputTokens,
        input.outputTokens,
        input.cacheReadTokens ?? 0,
        input.cacheWriteTokens ?? 0,
        input.estimatedCostUsd,
        Math.max(0, Math.round(input.latencyMs)),
        input.cacheHit,
        input.cacheLayer ?? null,
      ],
    );
  }

  async getDashboardOverview(tenantId: string, userId: string) {
    const [docStats, convCount, recentDocs, recentActivity, usageTotals] = await Promise.all([
      this.db.query<{ status: string; count: string }>(
        `SELECT status, COUNT(*)::text AS count
         FROM documents WHERE tenant_id = $1 AND deleted_at IS NULL
         GROUP BY status`,
        [tenantId],
      ),
      this.db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM conversations WHERE tenant_id = $1 AND user_id = $2 AND deleted_at IS NULL`,
        [tenantId, userId],
      ),
      this.db.query(
        `SELECT id, title, original_filename, status, size_bytes, created_at, updated_at
         FROM documents WHERE tenant_id = $1 AND deleted_at IS NULL
         ORDER BY created_at DESC LIMIT 6`,
        [tenantId],
      ),
      this.db.query(
        `SELECT id, action, resource_type, resource_id, details, created_at
         FROM audit_logs WHERE tenant_id = $1
         ORDER BY created_at DESC LIMIT 10`,
        [tenantId],
      ),
      this.db.query<{
        llm_requests: string;
        cache_hits: string;
        total_input_tokens: string;
        total_output_tokens: string;
        total_cache_read_tokens: string;
        total_cost_usd: string;
        avg_latency_ms: string;
      }>(
        `SELECT
           COUNT(*) FILTER (WHERE operation = 'llm')::text AS llm_requests,
           COUNT(*) FILTER (WHERE cache_hit = true)::text AS cache_hits,
           COALESCE(SUM(input_tokens), 0)::text AS total_input_tokens,
           COALESCE(SUM(output_tokens), 0)::text AS total_output_tokens,
           COALESCE(SUM(cache_read_tokens), 0)::text AS total_cache_read_tokens,
           COALESCE(SUM(estimated_cost_usd), 0)::text AS total_cost_usd,
           COALESCE(AVG(latency_ms), 0)::text AS avg_latency_ms
         FROM usage_records WHERE tenant_id = $1`,
        [tenantId],
      ),
    ]);

    const statusCounts: Record<string, number> = {};
    let totalDocuments = 0;
    for (const row of docStats.rows) {
      const count = Number(row.count);
      statusCounts[row.status] = count;
      totalDocuments += count;
    }

    const completedDocuments = statusCounts.COMPLETED ?? 0;
    const failedDocuments = statusCounts.FAILED ?? 0;
    const cancelledDocuments = statusCounts.CANCELLED ?? 0;
    const processingDocuments =
      totalDocuments - completedDocuments - failedDocuments - cancelledDocuments;

    const u = usageTotals.rows[0];
    return {
      documents: {
        total: totalDocuments,
        completed: completedDocuments,
        processing: Math.max(0, processingDocuments),
        failed: failedDocuments,
      },
      totalConversations: Number(convCount.rows[0]?.count ?? 0),
      recentDocuments: recentDocs.rows,
      recentActivity: recentActivity.rows,
      usage: {
        llmRequests: Number(u?.llm_requests ?? 0),
        cacheHits: Number(u?.cache_hits ?? 0),
        inputTokens: Number(u?.total_input_tokens ?? 0),
        outputTokens: Number(u?.total_output_tokens ?? 0),
        cacheReadTokens: Number(u?.total_cache_read_tokens ?? 0),
        estimatedCostUsd: Number(Number(u?.total_cost_usd ?? 0).toFixed(6)),
        avgLatencyMs: Math.round(Number(u?.avg_latency_ms ?? 0)),
      },
    };
  }
}
