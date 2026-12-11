import { ProviderException } from '../../../common/exceptions/app.exception.js';
import type {
  RerankCandidate,
  RerankResult,
  RerankerProvider,
} from '../../../shared/interfaces/reranker.interface.js';

export class JinaRerankerAdapter implements RerankerProvider {
  readonly providerName = 'jina';

  constructor(
    private readonly apiKey: string,
    readonly modelName: string,
  ) {}

  async rerank(query: string, candidates: RerankCandidate[], topN: number): Promise<RerankResult> {
    if (!this.apiKey) {
      throw new ProviderException('jina', 'JINA_API_KEY is not configured');
    }
    const start = Date.now();
    const res = await fetch('https://api.jina.ai/v1/rerank', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.modelName || 'jina-reranker-v2-base-multilingual',
        query,
        documents: candidates.map((c) => c.content),
        top_n: topN,
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new ProviderException('jina', `Jina rerank failed (${res.status}): ${body}`);
    }

    const payload = (await res.json()) as {
      results: Array<{ index: number; relevance_score: number }>;
    };

    return {
      items: payload.results.map((r, idx) => ({
        chunkId: candidates[r.index].chunkId,
        score: r.relevance_score,
        rank: idx + 1,
      })),
      provider: this.providerName,
      model: this.modelName,
      latencyMs: Date.now() - start,
    };
  }
}
