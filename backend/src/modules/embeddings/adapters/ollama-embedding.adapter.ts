import { ProviderException } from '../../../common/exceptions/app.exception.js';
import type {
  EmbeddingBatchResult,
  EmbeddingProvider,
} from '../../../shared/interfaces/embedding.interface.js';

export class OllamaEmbeddingAdapter implements EmbeddingProvider {
  readonly providerName = 'ollama';

  constructor(
    private readonly baseUrl: string,
    readonly modelName: string,
    readonly dimensions: number,
  ) {}

  async embedText(text: string): Promise<number[]> {
    const res = await this.embedBatch([text]);
    return res.embeddings[0];
  }

  async embedBatch(texts: string[]): Promise<EmbeddingBatchResult> {
    const start = Date.now();
    const response = await fetch(`${this.baseUrl}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.modelName, input: texts }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new ProviderException('ollama', `Ollama embed failed (${response.status}): ${body}`);
    }

    const payload = (await response.json()) as { embeddings: number[][] };
    const embeddings = payload.embeddings.map((vec) => this.fitDimensions(vec));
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

  private fitDimensions(vec: number[]): number[] {
    if (vec.length === this.dimensions) return vec;
    if (vec.length > this.dimensions) return vec.slice(0, this.dimensions);
    return [...vec, ...Array.from({ length: this.dimensions - vec.length }, () => 0)];
  }
}
