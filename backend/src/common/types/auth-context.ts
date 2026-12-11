import type { Request } from 'express';

export type TenantRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';

export interface AuthenticatedUser {
  userId: string;
  email: string;
  name: string;
  tenantId: string;
  role: TenantRole;
}

export interface RequestWithUser extends Request {
  user?: AuthenticatedUser;
}
