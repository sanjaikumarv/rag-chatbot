import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { TenantRole } from '../../common/types/auth-context.js';
import { DatabaseService } from '../../infrastructure/database/database.service.js';

export interface UserRecord {
  id: string;
  email: string;
  password_hash: string;
  name: string;
}

export interface MembershipRecord {
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  role: TenantRole;
}

@Injectable()
export class AuthRepository {
  constructor(private readonly db: DatabaseService) {}

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const res = await this.db.query<UserRecord>(
      'SELECT id, email, password_hash, name FROM users WHERE LOWER(email) = LOWER($1)',
      [email],
    );
    return res.rows[0] ?? null;
  }

  async findUserById(userId: string): Promise<Omit<UserRecord, 'password_hash'> | null> {
    const res = await this.db.query<Omit<UserRecord, 'password_hash'>>(
      'SELECT id, email, name FROM users WHERE id = $1',
      [userId],
    );
    return res.rows[0] ?? null;
  }

  async listMemberships(userId: string): Promise<MembershipRecord[]> {
    const res = await this.db.query<MembershipRecord>(
      `SELECT m.tenant_id, t.name AS tenant_name, t.slug AS tenant_slug, m.role
       FROM memberships m
       INNER JOIN tenants t ON t.id = m.tenant_id
       WHERE m.user_id = $1
       ORDER BY m.created_at ASC`,
      [userId],
    );
    return res.rows;
  }

  async createUserWithWorkspace(params: {
    email: string;
    passwordHash: string;
    name: string;
    workspaceName: string;
    workspaceSlug: string;
  }): Promise<{ userId: string; tenantId: string; role: TenantRole }> {
    const userId = randomUUID();
    const tenantId = randomUUID();
    const membershipId = randomUUID();
    const role: TenantRole = 'OWNER';

    await this.db.withTransaction(async (client) => {
      await client.query(
        'INSERT INTO users (id, email, password_hash, name) VALUES ($1, $2, $3, $4)',
        [userId, params.email.toLowerCase(), params.passwordHash, params.name],
      );
      await client.query('INSERT INTO tenants (id, name, slug) VALUES ($1, $2, $3)', [
        tenantId,
        params.workspaceName,
        params.workspaceSlug,
      ]);
      await client.query(
        'INSERT INTO memberships (id, user_id, tenant_id, role) VALUES ($1, $2, $3, $4)',
        [membershipId, userId, tenantId, role],
      );
      await client.query('INSERT INTO tenant_settings (tenant_id) VALUES ($1)', [tenantId]);
    });

    return { userId, tenantId, role };
  }
}
