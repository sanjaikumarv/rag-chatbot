import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DatabaseService } from '../../infrastructure/database/database.service.js';

export interface AuditLogInput {
  tenantId?: string | null;
  userId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

@Injectable()
export class AuditRepository {
  constructor(private readonly db: DatabaseService) {}

  async record(input: AuditLogInput): Promise<void> {
    await this.db.query(
      `INSERT INTO audit_logs
       (id, tenant_id, user_id, action, resource_type, resource_id, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
      [
        randomUUID(),
        input.tenantId ?? null,
        input.userId ?? null,
        input.action,
        input.resourceType,
        input.resourceId ?? null,
        JSON.stringify(input.details ?? {}),
        input.ipAddress ?? null,
      ],
    );
  }
}
