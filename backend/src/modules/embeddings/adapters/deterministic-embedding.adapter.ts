import { createHash } from 'node:crypto';
import type {
  EmbeddingBatchResult,
  EmbeddingProvider,
} from '../../../shared/interfaces/embedding.interface.js';

/**
 * Deterministic local embedding adapter for offline development and automated tests.
 * Generates normalized n-gram hashed vectors so semantically similar terms cluster together.
 */
export class DeterministicEmbeddingAdapter implements EmbeddingProvider {
  readonly providerName = 'local-deterministic';

  constructor(
    readonly modelName: string,
    readonly dimensions: number,
  ) {}

  async embedText(text: string): Promise<number[]> {
    const vector = Array.from({ length: this.dimensions }, () => 0);
    const tokens = text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 1);

    for (const token of tokens) {
      const digest = createHash('sha256').update(token).digest();
      for (let i = 0; i < 4; i++) {
        const idx = digest.readUInt16BE(i * 2) % this.dimensions;
        const sign = digest[8 + i] % 2 === 0 ? 1 : -1;
        vector[idx] += sign;
      }
    }

    const norm = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0)) || 1;
    return vector.map((v) => v / norm);
  }

  async embedBatch(texts: string[]): Promise<EmbeddingBatchResult> {
    const start = Date.now();
    const embeddings = await Promise.all(texts.map((t) => this.embedText(t)));
    return {
      embeddings,
      model: this.modelName,
      provider: this.providerName,
      dimensions: this.dimensions,
      totalTokens: texts.reduce((acc, t) => acc + Math.ceil(t.length / 4), 0),
      estimatedCostUsd: 0,
      latencyMs: Date.now() - start,
    };
  }
}
