import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.schema.js';
import { RedisCacheStore, sha256 } from './redis-cache.store.js';

export interface CachedChunkArtifact {
  chunkIndex: number;
  content: string;
  contentHash: string;
  tokenCount: number;
  metadata: Record<string, unknown>;
}

@Injectable()
export class DocumentProcessingCacheStrategy {
  readonly layerName = 'document_processing' as const;

  constructor(
    private readonly store: RedisCacheStore,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  buildStageKey(stage: 'extracted' | 'cleaned' | 'chunks', contentHash: string, cfgVersion: string): string {
    return `rag:cache:docproc:${stage}:${sha256(`${contentHash}:${cfgVersion}`)}`;
  }

  getTextStage(
    stage: 'extracted' | 'cleaned',
    contentHash: string,
    cfgVersion: string,
  ): Promise<string | null> {
    return this.store.getJson<string>(
      this.layerName,
      this.buildStageKey(stage, contentHash, cfgVersion),
    );
  }

  setTextStage(
    stage: 'extracted' | 'cleaned',
    contentHash: string,
    cfgVersion: string,
    text: string,
  ): Promise<void> {
    const ttl = this.configService.get('DOC_PROC_CACHE_TTL_SEC', { infer: true });
    return this.store.setJson(
      this.layerName,
      this.buildStageKey(stage, contentHash, cfgVersion),
      text,
      ttl,
    );
  }

  getChunks(contentHash: string, cfgVersion: string): Promise<CachedChunkArtifact[] | null> {
    return this.store.getJson<CachedChunkArtifact[]>(
      this.layerName,
      this.buildStageKey('chunks', contentHash, cfgVersion),
    );
  }

  setChunks(
    contentHash: string,
    cfgVersion: string,
    chunks: CachedChunkArtifact[],
  ): Promise<void> {
    const ttl = this.configService.get('DOC_PROC_CACHE_TTL_SEC', { infer: true });
    return this.store.setJson(
      this.layerName,
      this.buildStageKey('chunks', contentHash, cfgVersion),
      chunks,
      ttl,
    );
  }
}
