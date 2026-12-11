import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EntityNotFoundException } from '../../common/exceptions/app.exception.js';
import type { AuthenticatedUser } from '../../common/types/auth-context.js';
import type { AppEnv } from '../../config/env.schema.js';
import { AuditRepository } from '../audit/audit.repository.js';
import type { InviteMemberDto, UpdateTenantSettingsDto } from './tenants.dto.js';
import { TenantsRepository, type TenantSettingsRecord } from './tenants.repository.js';

@Injectable()
export class TenantsService {
  constructor(
    private readonly tenantsRepo: TenantsRepository,
    private readonly configService: ConfigService<AppEnv, true>,
    private readonly auditRepo: AuditRepository,
  ) {}

  async getCurrentTenant(tenantId: string) {
    const tenant = await this.tenantsRepo.getTenantWithCorpusVersion(tenantId);
    if (!tenant) {
      throw new EntityNotFoundException('Tenant', tenantId);
    }
    return tenant;
  }

  async getCorpusVersion(tenantId: string): Promise<number> {
    const tenant = await this.tenantsRepo.getTenantWithCorpusVersion(tenantId);
    return tenant?.corpus_version ?? 1;
  }

  async bumpCorpusVersion(tenantId: string): Promise<number> {
    return this.tenantsRepo.incrementCorpusVersion(tenantId);
  }

  async getSettings(tenantId: string): Promise<TenantSettingsRecord> {
    const existing = await this.tenantsRepo.getSettings(tenantId);
    if (existing) {
      return existing;
    }
    return {
      tenant_id: tenantId,
      llm_provider: this.configService.get('LLM_PROVIDER', { infer: true }),
      llm_model: this.configService.get('LLM_MODEL', { infer: true }),
      embedding_provider: this.configService.get('EMBEDDING_PROVIDER', { infer: true }),
      embedding_model: this.configService.get('EMBEDDING_MODEL', { infer: true }),
      reranker_provider: this.configService.get('RERANKER_PROVIDER', { infer: true }),
      top_k: 8,
      similarity_threshold: 0.35,
      rerank_top_n: 5,
      cache_enabled: this.configService.get('CACHE_ENABLED', { infer: true }),
      semantic_cache_threshold: this.configService.get('SEMANTIC_CACHE_THRESHOLD', {
        infer: true,
      }),
      exact_cache_ttl_sec: this.configService.get('EXACT_CACHE_TTL_SEC', { infer: true }),
      semantic_cache_ttl_sec: this.configService.get('SEMANTIC_CACHE_TTL_SEC', { infer: true }),
    };
  }

  async updateSettings(user: AuthenticatedUser, dto: UpdateTenantSettingsDto) {
    const updated = await this.tenantsRepo.updateSettings(user.tenantId, dto);
    await this.auditRepo.record({
      tenantId: user.tenantId,
      userId: user.userId,
      action: 'TENANT_SETTINGS_UPDATED',
      resourceType: 'tenant_settings',
      resourceId: user.tenantId,
      details: dto,
    });
    return updated;
  }

  async listMembers(tenantId: string) {
    return this.tenantsRepo.listMembers(tenantId);
  }

  async addMember(user: AuthenticatedUser, dto: InviteMemberDto) {
    const targetUserId = await this.tenantsRepo.upsertMemberByEmail(
      user.tenantId,
      dto.email,
      dto.role,
    );
    if (!targetUserId) {
      throw new EntityNotFoundException('User', dto.email);
    }
    await this.auditRepo.record({
      tenantId: user.tenantId,
      userId: user.userId,
      action: 'TENANT_MEMBER_UPDATED',
      resourceType: 'membership',
      resourceId: targetUserId,
      details: { email: dto.email, role: dto.role },
    });
    return { addedUserId: targetUserId, role: dto.role };
  }
}
