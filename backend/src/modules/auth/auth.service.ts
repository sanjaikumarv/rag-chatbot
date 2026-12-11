import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'node:crypto';
import type { AuthenticatedUser } from '../../common/types/auth-context.js';
import { AuditRepository } from '../audit/audit.repository.js';
import type { LoginDto, RegisterDto } from './auth.dto.js';
import { AuthRepository } from './auth.repository.js';
import { PasswordHasherService } from './password-hasher.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly authRepo: AuthRepository,
    private readonly passwordHasher: PasswordHasherService,
    private readonly jwtService: JwtService,
    private readonly auditRepo: AuditRepository,
  ) {}

  async register(dto: RegisterDto, ipAddress?: string) {
    const existing = await this.authRepo.findUserByEmail(dto.email);
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await this.passwordHasher.hash(dto.password);
    const workspaceName = dto.workspaceName ?? `${dto.name}'s Workspace`;
    const baseSlug = workspaceName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const workspaceSlug = `${baseSlug || 'workspace'}-${randomBytes(3).toString('hex')}`;

    const created = await this.authRepo.createUserWithWorkspace({
      email: dto.email,
      passwordHash,
      name: dto.name,
      workspaceName,
      workspaceSlug,
    });

    const userContext: AuthenticatedUser = {
      userId: created.userId,
      email: dto.email.toLowerCase(),
      name: dto.name,
      tenantId: created.tenantId,
      role: created.role,
    };

    const accessToken = await this.jwtService.signAsync(userContext);
    await this.auditRepo.record({
      tenantId: created.tenantId,
      userId: created.userId,
      action: 'AUTH_REGISTER',
      resourceType: 'user',
      resourceId: created.userId,
      ipAddress,
    });

    const memberships = await this.authRepo.listMemberships(created.userId);
    return { accessToken, user: userContext, memberships };
  }

  async login(dto: LoginDto, ipAddress?: string) {
    const user = await this.authRepo.findUserByEmail(dto.email);
    if (!user || !(await this.passwordHasher.verify(dto.password, user.password_hash))) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const memberships = await this.authRepo.listMemberships(user.id);
    if (memberships.length === 0) {
      throw new ForbiddenException('User has no active workspace memberships');
    }

    const activeMembership = dto.tenantId
      ? memberships.find((m) => m.tenant_id === dto.tenantId)
      : memberships[0];

    if (!activeMembership) {
      throw new ForbiddenException('You do not belong to the requested tenant workspace');
    }

    const userContext: AuthenticatedUser = {
      userId: user.id,
      email: user.email,
      name: user.name,
      tenantId: activeMembership.tenant_id,
      role: activeMembership.role,
    };

    const accessToken = await this.jwtService.signAsync(userContext);
    await this.auditRepo.record({
      tenantId: activeMembership.tenant_id,
      userId: user.id,
      action: 'AUTH_LOGIN',
      resourceType: 'user',
      resourceId: user.id,
      ipAddress,
    });

    return { accessToken, user: userContext, memberships };
  }

  async switchTenant(user: AuthenticatedUser, targetTenantId: string) {
    const memberships = await this.authRepo.listMemberships(user.userId);
    const match = memberships.find((m) => m.tenant_id === targetTenantId);
    if (!match) {
      throw new ForbiddenException('Access denied for target workspace');
    }

    const nextContext: AuthenticatedUser = {
      ...user,
      tenantId: match.tenant_id,
      role: match.role,
    };
    const accessToken = await this.jwtService.signAsync(nextContext);
    return { accessToken, user: nextContext, memberships };
  }

  async getProfile(user: AuthenticatedUser) {
    const memberships = await this.authRepo.listMemberships(user.userId);
    return { user, memberships };
  }
}
