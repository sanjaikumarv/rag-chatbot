import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import { FileValidatorService } from '../../modules/documents/application/services/file-validator.service.js';
import { RolesGuard } from './roles.guard.js';

describe('Security: RolesGuard & FileValidatorService', () => {
  it('enforces RBAC roles via RolesGuard', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(['OWNER', 'ADMIN']),
    } as unknown as Reflector;
    const guard = new RolesGuard(reflector);

    const makeCtx = (role: string) =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: { role } }),
        }),
      }) as unknown as ExecutionContext;

    expect(guard.canActivate(makeCtx('ADMIN'))).toBe(true);
    expect(() => guard.canActivate(makeCtx('VIEWER'))).toThrow(ForbiddenException);
  });

  it('validates PDF magic bytes and rejects spoofed PDF files', () => {
    const validator = new FileValidatorService({
      get: () => 10,
    } as unknown as ConfigService<AppEnv, true>);

    expect(() =>
      validator.validate({
        originalname: 'evil.pdf',
        mimetype: 'application/pdf',
        size: 16,
        buffer: Buffer.from('NOT_A_PDF_HEADER'),
      }),
    ).toThrow(/Invalid PDF/);

    const ok = validator.validate({
      originalname: 'guide ../final.pdf',
      mimetype: 'application/pdf',
      size: 12,
      buffer: Buffer.from('%PDF-1.7 ...'),
    });
    expect(ok.sanitizedFilename).toBe('guide_.._final.pdf');
    expect(ok.mimeType).toBe('application/pdf');
  });
});
