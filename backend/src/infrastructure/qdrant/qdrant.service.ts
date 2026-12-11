import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QdrantClient } from '@qdrant/js-client-rest';
import type { AppEnv } from '../../config/env.schema.js';
import { StructuredLogger } from '../../common/logger/structured-logger.service.js';

@Injectable()
export class QdrantService implements OnModuleInit {
  private readonly client: QdrantClient;
  readonly chunksCollection: string;
  readonly semanticCacheCollection: string;
  readonly vectorDimensions: number;

  constructor(
    configService: ConfigService<AppEnv, true>,
    private readonly logger: StructuredLogger,
  ) {
    this.client = new QdrantClient({
      url: configService.get('QDRANT_URL', { infer: true }),
      apiKey: configService.get('QDRANT_API_KEY', { infer: true }),
    });
    this.chunksCollection = configService.get('QDRANT_CHUNKS_COLLECTION', { infer: true });
    this.semanticCacheCollection = configService.get('QDRANT_SEMANTIC_CACHE_COLLECTION', {
      infer: true,
    });
    this.vectorDimensions = configService.get('EMBEDDING_DIMENSIONS', { infer: true });
  }

  async onModuleInit(): Promise<void> {
    await this.ensureCollections().catch((error) => {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Qdrant initialization deferred (service unavailable?): ${msg}`, 'Qdrant');
    });
  }

  getClient(): QdrantClient {
    return this.client;
  }

  async ensureCollections(): Promise<void> {
    await this.ensureCollection(this.chunksCollection, [
      'tenantId',
      'documentId',
      'versionId',
      'status',
    ]);
    await this.ensureCollection(this.semanticCacheCollection, [
      'tenantId',
      'permissionScopeHash',
      'corpusVersion',
      'modelVersion',
      'promptVersion',
    ]);
  }

  private async ensureCollection(name: string, indexFields: string[]): Promise<void> {
    const existing = await this.client.getCollections();
    const exists = existing.collections.some((c) => c.name === name);
    if (!exists) {
      await this.client.createCollection(name, {
        vectors: { size: this.vectorDimensions, distance: 'Cosine' },
      });
      for (const field of indexFields) {
        await this.client.createPayloadIndex(name, {
          field_name: field,
          field_schema: 'keyword',
        });
      }
      this.logger.log(`Created Qdrant collection '${name}'`, 'Qdrant');
    }
  }

  async ping(): Promise<boolean> {
    try {
      await this.client.getCollections();
      return true;
    } catch {
      return false;
    }
  }
}
