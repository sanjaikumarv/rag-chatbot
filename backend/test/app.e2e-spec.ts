import { getQueueToken } from '@nestjs/bullmq';
import { INestApplication } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { DatabaseService } from '../src/infrastructure/database/database.service.js';
import { QdrantService } from '../src/infrastructure/qdrant/qdrant.service.js';
import {
  DOCUMENT_CLEANUP_QUEUE,
  DOCUMENT_INGESTION_QUEUE,
} from '../src/infrastructure/queue/queue.constants.js';
import { RedisService } from '../src/infrastructure/redis/redis.service.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue({ ping: async () => true, query: async () => ({ rows: [] }) })
      .overrideProvider(RedisService)
      .useValue({
        isAvailable: () => false,
        ensureConnected: async () => false,
        getBullMqConnectionOptions: () => ({ host: 'localhost', port: 6379 }),
        ping: async () => false,
        publish: async () => undefined,
      })
      .overrideProvider(QdrantService)
      .useValue({ ensureCollections: async () => undefined, ping: async () => false })
      .overrideProvider(getQueueToken(DOCUMENT_INGESTION_QUEUE))
      .useValue({ add: vi.fn() })
      .overrideProvider(getQueueToken(DOCUMENT_CLEANUP_QUEUE))
      .useValue({ add: vi.fn() })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer()).get('/').expect(200).expect('Hello World!');
  });

  afterEach(async () => {
    await app.close();
  });
});
