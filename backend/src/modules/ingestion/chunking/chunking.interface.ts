import { createHash } from 'node:crypto';

export interface ChunkingOptions {
  chunkSize: number;
  chunkOverlap: number;
}

export interface TextChunk {
  chunkIndex: number;
  content: string;
  contentHash: string;
  tokenCount: number;
  metadata: Record<string, unknown>;
}

export interface ChunkingStrategy {
  readonly strategyName: string;
  chunk(text: string, options?: Partial<ChunkingOptions>): TextChunk[];
}

export function buildTextChunk(
  chunkIndex: number,
  content: string,
  metadata: Record<string, unknown> = {},
): TextChunk {
  const normalized = content.trim();
  return {
    chunkIndex,
    content: normalized,
    contentHash: createHash('sha256').update(normalized).digest('hex'),
    tokenCount: Math.max(1, Math.ceil(normalized.length / 4)),
    metadata,
  };
}
