import { NestFactory } from '@nestjs/core';
import { StructuredLogger } from '../common/logger/structured-logger.service.js';
import { WorkerModule } from './worker.module.js';

async function bootstrapWorker(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule, {
    bufferLogs: true,
  });
  const logger = app.get(StructuredLogger);
  app.useLogger(logger);
  app.enableShutdownHooks();

  logger.log('RAG ingestion worker process started and listening to BullMQ queues', 'WorkerMain');

  const shutdown = async (signal: string) => {
    logger.log(`Received ${signal}, shutting down worker gracefully`, 'WorkerMain');
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

await bootstrapWorker();
