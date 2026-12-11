import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../infrastructure/database/database.service.js';
import type { CachedCitation } from '../caching/exact-response.cache.js';

export interface ConversationRow {
  id: string;
  tenant_id: string;
  user_id: string;
  title: string;
  summary: string | null;
  created_at: string;
  updated_at: string;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  tenant_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  token_count: number;
  cache_hit_type: string | null;
  provider: string | null;
  model: string | null;
  latency_ms: number | null;
  estimated_cost_usd: number | null;
  created_at: string;
}

@Injectable()
export class ConversationsRepository {
  constructor(private readonly db: DatabaseService) {}

  async create(tenantId: string, userId: string, title: string): Promise<ConversationRow> {
    const res = await this.db.query<ConversationRow>(
      `INSERT INTO conversations (id, tenant_id, user_id, title)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [randomUUID(), tenantId, userId, title],
    );
    return res.rows[0];
  }

  async list(tenantId: string, userId: string): Promise<ConversationRow[]> {
    const res = await this.db.query<ConversationRow>(
      `SELECT * FROM conversations
       WHERE tenant_id = $1 AND user_id = $2 AND deleted_at IS NULL
       ORDER BY updated_at DESC LIMIT 100`,
      [tenantId, userId],
    );
    return res.rows;
  }

  async findById(
    tenantId: string,
    userId: string,
    conversationId: string,
  ): Promise<ConversationRow | null> {
    const res = await this.db.query<ConversationRow>(
      `SELECT * FROM conversations
       WHERE id = $1 AND tenant_id = $2 AND user_id = $3 AND deleted_at IS NULL`,
      [conversationId, tenantId, userId],
    );
    return res.rows[0] ?? null;
  }

  async rename(
    tenantId: string,
    userId: string,
    conversationId: string,
    title: string,
  ): Promise<ConversationRow | null> {
    const res = await this.db.query<ConversationRow>(
      `UPDATE conversations SET title = $4, updated_at = NOW()
       WHERE id = $1 AND tenant_id = $2 AND user_id = $3 AND deleted_at IS NULL
       RETURNING *`,
      [conversationId, tenantId, userId, title],
    );
    return res.rows[0] ?? null;
  }

  async softDelete(tenantId: string, userId: string, conversationId: string): Promise<boolean> {
    const res = await this.db.query(
      `UPDATE conversations SET deleted_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND tenant_id = $2 AND user_id = $3 AND deleted_at IS NULL`,
      [conversationId, tenantId, userId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async listMessagesWithCitations(conversationId: string, limit: number, before?: string) {
    const msgRes = await this.db.query<MessageRow>(
      `SELECT * FROM messages
       WHERE conversation_id = $1
         AND ($2::timestamptz IS NULL OR created_at < $2::timestamptz)
       ORDER BY created_at DESC LIMIT $3`,
      [conversationId, before ?? null, limit],
    );
    const messages = msgRes.rows.reverse();
    if (messages.length === 0) return [];

    const messageIds = messages.map((m) => m.id);
    const citRes = await this.db.query<{
      id: string;
      message_id: string;
      document_id: string;
      chunk_id: string;
      score: number;
      snippet: string;
      rank: number;
      document_title: string;
    }>(
      `SELECT c.id, c.message_id, c.document_id, c.chunk_id, c.score, c.snippet, c.rank,
              COALESCE(d.title, 'Document') AS document_title
       FROM citations c
       LEFT JOIN documents d ON d.id = c.document_id
       WHERE c.message_id = ANY($1::uuid[])
       ORDER BY c.rank ASC`,
      [messageIds],
    );

    const byMessage = new Map<string, typeof citRes.rows>();
    for (const c of citRes.rows) {
      const list = byMessage.get(c.message_id) ?? [];
      list.push(c);
      byMessage.set(c.message_id, list);
    }

    return messages.map((m) => ({
      ...m,
      citations: byMessage.get(m.id) ?? [],
    }));
  }

  async appendMessage(params: {
    conversationId: string;
    tenantId: string;
    role: 'user' | 'assistant';
    content: string;
    tokenCount: number;
    cacheHitType?: string | null;
    provider?: string | null;
    model?: string | null;
    latencyMs?: number | null;
    estimatedCostUsd?: number | null;
    citations?: CachedCitation[];
  }): Promise<MessageRow> {
    const messageId = randomUUID();
    return this.db.withTransaction(async (client) => {
      const msgRes = await client.query<MessageRow>(
        `INSERT INTO messages
         (id, conversation_id, tenant_id, role, content, token_count, cache_hit_type, provider, model, latency_ms, estimated_cost_usd)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          messageId,
          params.conversationId,
          params.tenantId,
          params.role,
          params.content,
          params.tokenCount,
          params.cacheHitType ?? null,
          params.provider ?? null,
          params.model ?? null,
          params.latencyMs ?? null,
          params.estimatedCostUsd ?? null,
        ],
      );

      for (const cit of params.citations ?? []) {
        await client.query(
          `INSERT INTO citations (id, message_id, document_id, chunk_id, score, snippet, rank)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            randomUUID(),
            messageId,
            cit.documentId,
            cit.chunkId,
            cit.score,
            cit.snippet,
            cit.rank,
          ],
        );
      }

      await client.query('UPDATE conversations SET updated_at = NOW() WHERE id = $1', [
        params.conversationId,
      ]);

      return msgRes.rows[0];
    });
  }
}
