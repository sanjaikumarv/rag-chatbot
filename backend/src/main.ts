import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';
import { StructuredLogger } from './common/logger/structured-logger.service.js';
import type { AppEnv } from './config/env.schema.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    bufferLogs: true,
  });

  const logger = app.get(StructuredLogger);
  app.useLogger(logger);
  app.enableShutdownHooks();

  const config = app.get(ConfigService<AppEnv, true>);
  const corsOrigins = config
    .get('CORS_ORIGINS', { infer: true })
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  app.setGlobalPrefix('api', {
    exclude: ['/', 'health/live', 'health/ready'],
  });

  const port = config.get('PORT', { infer: true });
  await app.listen(port);
  logger.log(`RAG API server listening on port ${port}`, 'Bootstrap');
}
await bootstrap();
