import { HttpException, HttpStatus } from '@nestjs/common';

export class AppException extends HttpException {
  constructor(
    public readonly code: string,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    public readonly details?: Record<string, unknown>,
  ) {
    super({ code, message, details }, status);
  }
}

export class EntityNotFoundException extends AppException {
  constructor(resource: string, identifier?: string) {
    super(
      'NOT_FOUND',
      identifier ? `${resource} '${identifier}' was not found` : `${resource} was not found`,
      HttpStatus.NOT_FOUND,
    );
  }
}

export class UnauthorizedTenantException extends AppException {
  constructor(message = 'Access denied for this tenant or resource') {
    super('FORBIDDEN', message, HttpStatus.FORBIDDEN);
  }
}

export class StorageException extends AppException {
  constructor(message: string, details?: Record<string, unknown>) {
    super('STORAGE_ERROR', message, HttpStatus.INTERNAL_SERVER_ERROR, details);
  }
}

export class ProviderException extends AppException {
  constructor(provider: string, message: string, status = HttpStatus.BAD_GATEWAY) {
    super('PROVIDER_ERROR', `[${provider}] ${message}`, status, { provider });
  }
}
