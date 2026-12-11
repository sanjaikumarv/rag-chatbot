import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  name: z.string().min(2).max(120),
  workspaceName: z.string().min(2).max(120).optional(),
});

export const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(128),
  tenantId: z.string().uuid().optional(),
});

export const switchTenantSchema = z.object({
  tenantId: z.string().uuid(),
});

export type RegisterDto = z.infer<typeof registerSchema>;
export type LoginDto = z.infer<typeof loginSchema>;
export type SwitchTenantDto = z.infer<typeof switchTenantSchema>;
