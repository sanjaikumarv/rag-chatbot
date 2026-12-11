import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { StructuredLogger } from '../logger/structured-logger.service.js';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: StructuredLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = (request.headers['x-request-id'] as string | undefined) ?? 'unknown';

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const payload = this.extractPayload(exception, status);

    this.logger.error(
      `HTTP ${status} ${request.method} ${request.url}: ${payload.message}`,
      exception instanceof Error ? exception.stack : undefined,
      GlobalExceptionFilter.name,
    );

    if (response.headersSent) {
      return;
    }

    response.status(status).json({
      statusCode: status,
      code: payload.code,
      message: payload.message,
      ...(payload.details ? { details: payload.details } : {}),
      requestId,
      timestamp: new Date().toISOString(),
    });
  }

  private extractPayload(
    exception: unknown,
    status: number,
  ): { code: string; message: string; details?: unknown } {
    if (exception instanceof HttpException) {
      const res = exception.getResponse();
      if (typeof res === 'string') {
        return { code: 'HTTP_ERROR', message: res };
      }
      if (typeof res === 'object' && res !== null) {
        const obj = res as Record<string, unknown>;
        return {
          code: typeof obj.code === 'string' ? obj.code : 'HTTP_ERROR',
          message:
            typeof obj.message === 'string'
              ? obj.message
              : Array.isArray(obj.message)
                ? obj.message.join('; ')
                : 'Request failed',
          details: obj.details,
        };
      }
    }

    const isProd = process.env.NODE_ENV === 'production';
    const message =
      !isProd && exception instanceof Error
        ? exception.message
        : status >= 500
          ? 'An unexpected internal error occurred'
          : 'Request failed';

    return { code: 'INTERNAL_ERROR', message };
  }
}
