import { INestApplication } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { DatabaseService } from '../src/infrastructure/database/database.service.js';
import {
  DOCUMENT_CLEANUP_QUEUE,
  DOCUMENT_INGESTION_QUEUE,
} from '../src/infrastructure/queue/queue.constants.js';
import { QdrantService } from '../src/infrastructure/qdrant/qdrant.service.js';
import { RedisService } from '../src/infrastructure/redis/redis.service.js';

describe('RAG Chatbot E2E (with controlled infrastructure doubles)', () => {
  let app: INestApplication<App>;
  const docs = new Map<string, Record<string, unknown>>();
  const jobs = new Map<string, Record<string, unknown>>();
  const users = new Map<string, Record<string, unknown>>();
  const memberships = new Map<string, Record<string, unknown>[]>();
  const conversations = new Map<string, Record<string, unknown>>();
  const redisStore = new Map<string, string>();

  const mockDb = {
    ping: vi.fn().mockResolvedValue(true),
    withTransaction: vi.fn(async (fn: (client: unknown) => Promise<unknown>) =>
      fn({ query: mockDb.query }),
    ),
    query: vi.fn(async (sql: string, params: unknown[] = []) => {
      if (sql.includes('FROM users WHERE LOWER(email)')) {
        const u = users.get(String(params[0]).toLowerCase());
        return { rows: u ? [u] : [], rowCount: u ? 1 : 0 };
      }
      if (sql.includes('INSERT INTO users')) {
        users.set(String(params[1]).toLowerCase(), {
          id: params[0],
          email: params[1],
          password_hash: params[2],
          name: params[3],
        });
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO tenants')) {
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO memberships')) {
        const list = memberships.get(String(params[1])) ?? [];
        list.push({
          tenant_id: params[2],
          tenant_name: 'Test Workspace',
          tenant_slug: 'test-ws',
          role: params[3],
        });
        memberships.set(String(params[1]), list);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('FROM memberships m')) {
        return { rows: memberships.get(String(params[0])) ?? [] };
      }
      if (sql.includes('INSERT INTO documents')) {
        const doc = {
          id: params[0],
          tenant_id: params[1],
          created_by: params[2],
          title: params[3],
          original_filename: params[4],
          mime_type: params[5],
          size_bytes: params[6],
          current_version_id: params[7],
          status: 'UPLOADED',
          deleted_at: null,
        };
        docs.set(String(params[0]), doc);
        return { rows: [doc], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO document_versions')) {
        return { rows: [{ id: params[0], document_id: params[1], storage_key: params[4] }] };
      }
      if (sql.includes('INSERT INTO ingestion_jobs')) {
        const job = {
          id: params[0],
          document_id: params[1],
          version_id: params[2],
          tenant_id: params[3],
          status: 'QUEUED',
          current_stage: 'QUEUED',
          progress_percentage: 0,
        };
        jobs.set(String(params[1]), job);
        return { rows: [job] };
      }
      if (sql.includes('FROM documents WHERE id = $1 AND tenant_id = $2')) {
        const doc = docs.get(String(params[0]));
        const match = doc && doc.tenant_id === params[1] && !doc.deleted_at ? doc : null;
        return { rows: match ? [match] : [] };
      }
      if (sql.includes('FROM ingestion_jobs') && sql.includes('document_id = $2')) {
        const job = jobs.get(String(params[1]));
        const match = job && job.tenant_id === params[0] ? job : null;
        return { rows: match ? [match] : [] };
      }
      if (sql.includes('INSERT INTO conversations')) {
        const conv = { id: params[0], tenant_id: params[1], user_id: params[2], title: params[3] };
        conversations.set(String(params[0]), conv);
        return { rows: [conv] };
      }
      if (sql.includes('FROM conversations') && sql.includes('id = $1')) {
        const conv = conversations.get(String(params[0]));
        return { rows: conv && conv.tenant_id === params[1] ? [conv] : [] };
      }
      if (sql.includes('INSERT INTO messages')) {
        return { rows: [{ id: params[0], role: params[3], content: params[4] }] };
      }
      return { rows: [], rowCount: 0 };
    }),
  };

  const mockRedisClient = {
    status: 'ready',
    get: vi.fn(async (k: string) => redisStore.get(k) ?? null),
    set: vi.fn(async (k: string, v: string) => {
      redisStore.set(k, v);
      return 'OK';
    }),
    mget: vi.fn(async (keys: string[]) => keys.map((k) => redisStore.get(k) ?? null)),
    ping: vi.fn().mockResolvedValue('PONG'),
    quit: vi.fn().mockResolvedValue('OK'),
  };

  beforeAll(async () => {
    process.env.LLM_PROVIDER = 'mock';
    process.env.EMBEDDING_PROVIDER = 'local-deterministic';
    process.env.NODE_ENV = 'test';

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue(mockDb)
      .overrideProvider(RedisService)
      .useValue({
        isAvailable: () => true,
        ensureConnected: async () => true,
        getClient: () => mockRedisClient,
        getBullMqConnectionOptions: () => ({ host: 'localhost', port: 6379 }),
        createSubscriber: () => ({ duplicate: () => ({ on: vi.fn(), subscribe: vi.fn().mockResolvedValue(undefined), unsubscribe: vi.fn().mockResolvedValue(undefined), quit: vi.fn().mockResolvedValue(undefined) }) }),
        ping: async () => true,
        publish: async () => undefined,
      })
      .overrideProvider(QdrantService)
      .useValue({
        chunksCollection: 'rag_chunks',
        semanticCacheCollection: 'rag_semantic_cache',
        ensureCollections: async () => undefined,
        ping: async () => true,
        getClient: () => ({
          query: async () => ({ points: [] }),
          upsert: async () => undefined,
          delete: async () => undefined,
        }),
      })
      .overrideProvider(getQueueToken(DOCUMENT_INGESTION_QUEUE))
      .useValue({ add: vi.fn().mockResolvedValue({ id: 'bull-1' }), getJob: vi.fn() })
      .overrideProvider(getQueueToken(DOCUMENT_CLEANUP_QUEUE))
      .useValue({ add: vi.fn().mockResolvedValue({ id: 'clean-1' }) })
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['/', 'health/live', 'health/ready'] });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers users, enforces tenant isolation, uploads docs, and streams chat answers', async () => {
    const regA = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'alice@a.com', password: 'Password123!', name: 'Alice', workspaceName: 'Org A' })
      .expect(201);

    const tokenA = regA.body.accessToken as string;
    expect(tokenA).toBeTruthy();

    const uploadRes = await request(app.getHttpServer())
      .post('/api/documents/upload')
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from('Company handbook: 25 paid leave days.'), 'handbook.txt')
      .expect(201);

    const docId = uploadRes.body.document.id as string;
    expect(uploadRes.body.status).toBe('QUEUED');

    const regB = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'bob@b.com', password: 'Password123!', name: 'Bob', workspaceName: 'Org B' })
      .expect(201);

    await request(app.getHttpServer())
      .get(`/api/documents/${docId}`)
      .set('Authorization', `Bearer ${regB.body.accessToken as string}`)
      .expect(404);

    const chatRes = await request(app.getHttpServer())
      .post('/api/chat/ask')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ question: 'What is our leave policy?' })
      .expect(201);

    expect(chatRes.body.answer).toContain('could not find relevant information');
    expect(chatRes.body.conversationId).toBeTruthy();
  });
});
