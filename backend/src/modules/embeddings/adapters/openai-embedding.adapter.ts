import { ProviderException } from '../../../common/exceptions/app.exception.js';
import type {
  EmbeddingBatchResult,
  EmbeddingProvider,
} from '../../../shared/interfaces/embedding.interface.js';

export class OpenAiEmbeddingAdapter implements EmbeddingProvider {
  readonly providerName = 'openai';

  constructor(
    private readonly apiKey: string,
    private readonly baseUrl: string,
    readonly modelName: string,
    readonly dimensions: number,
  ) {}

  async embedText(text: string): Promise<number[]> {
    const result = await this.embedBatch([text]);
    return result.embeddings[0];
  }

  async embedBatch(texts: string[]): Promise<EmbeddingBatchResult> {
    if (!this.apiKey) {
      throw new ProviderException('openai', 'OPENAI_API_KEY is not configured');
    }
    const start = Date.now();
    const response = await fetch(`${this.baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.modelName,
        input: texts,
        dimensions: this.dimensions,
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new ProviderException('openai', `Embeddings API failed (${response.status}): ${errText}`);
    }

    const payload = (await response.json()) as {
      data: Array<{ index: number; embedding: number[] }>;
      usage?: { total_tokens?: number };
    };

    const sorted = payload.data.slice().sort((a, b) => a.index - b.index);
    const totalTokens = payload.usage?.total_tokens ?? 0;
    const costPerMillion = this.modelName.includes('large') ? 0.13 : 0.02;

    return {
      embeddings: sorted.map((d) => d.embedding),
      model: this.modelName,
      provider: this.providerName,
      dimensions: this.dimensions,
      totalTokens,
      estimatedCostUsd: (totalTokens / 1_000_000) * costPerMillion,
      latencyMs: Date.now() - start,
    };
  }
}
