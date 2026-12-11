import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { TenantRole } from '../../common/types/auth-context.js';
import { DatabaseService } from '../../infrastructure/database/database.service.js';
import type { UpdateTenantSettingsDto } from './tenants.dto.js';

export interface TenantSettingsRecord {
  tenant_id: string;
  llm_provider: string;
  llm_model: string;
  embedding_provider: string;
  embedding_model: string;
  reranker_provider: string;
  top_k: number;
  similarity_threshold: number;
  rerank_top_n: number;
  cache_enabled: boolean;
  semantic_cache_threshold: number;
  exact_cache_ttl_sec: number;
  semantic_cache_ttl_sec: number;
}

@Injectable()
export class TenantsRepository {
  constructor(private readonly db: DatabaseService) {}

  async getTenantWithCorpusVersion(tenantId: string) {
    const res = await this.db.query<{
      id: string;
      name: string;
      slug: string;
      corpus_version: number;
      created_at: string;
    }>('SELECT id, name, slug, corpus_version, created_at FROM tenants WHERE id = $1', [tenantId]);
    return res.rows[0] ?? null;
  }

  async incrementCorpusVersion(tenantId: string): Promise<number> {
    const res = await this.db.query<{ corpus_version: number }>(
      `UPDATE tenants SET corpus_version = corpus_version + 1, updated_at = NOW()
       WHERE id = $1 RETURNING corpus_version`,
      [tenantId],
    );
    return res.rows[0]?.corpus_version ?? 1;
  }

  async getSettings(tenantId: string): Promise<TenantSettingsRecord | null> {
    const res = await this.db.query<TenantSettingsRecord>(
      'SELECT * FROM tenant_settings WHERE tenant_id = $1',
      [tenantId],
    );
    return res.rows[0] ?? null;
  }

  async updateSettings(
    tenantId: string,
    dto: UpdateTenantSettingsDto,
  ): Promise<TenantSettingsRecord> {
    const fields = Object.entries(dto).filter(([, value]) => value !== undefined);
    if (fields.length === 0) {
      const existing = await this.getSettings(tenantId);
      if (existing) return existing;
    }

    const setClauses = fields.map(([key], idx) => `${key} = $${idx + 2}`);
    const values = fields.map(([, value]) => value);

    const res = await this.db.query<TenantSettingsRecord>(
      `UPDATE tenant_settings
       SET ${setClauses.length > 0 ? `${setClauses.join(', ')}, ` : ''}updated_at = NOW()
       WHERE tenant_id = $1
       RETURNING *`,
      [tenantId, ...values],
    );
    return res.rows[0];
  }

  async listMembers(tenantId: string) {
    const res = await this.db.query<{
      membership_id: string;
      user_id: string;
      email: string;
      name: string;
      role: TenantRole;
      created_at: string;
    }>(
      `SELECT m.id AS membership_id, u.id AS user_id, u.email, u.name, m.role, m.created_at
       FROM memberships m
       INNER JOIN users u ON u.id = m.user_id
       WHERE m.tenant_id = $1
       ORDER BY m.created_at ASC`,
      [tenantId],
    );
    return res.rows;
  }

  async upsertMemberByEmail(tenantId: string, email: string, role: TenantRole) {
    const userRes = await this.db.query<{ id: string }>(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
      [email],
    );
    const user = userRes.rows[0];
    if (!user) {
      return null;
    }
    await this.db.query(
      `INSERT INTO memberships (id, user_id, tenant_id, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, tenant_id) DO UPDATE SET role = EXCLUDED.role`,
      [randomUUID(), user.id, tenantId, role],
    );
    return user.id;
  }
}
