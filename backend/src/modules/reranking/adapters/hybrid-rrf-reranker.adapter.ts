import type {
  RerankCandidate,
  RerankResult,
  RerankerProvider,
} from '../../../shared/interfaces/reranker.interface.js';

export class HybridRrfRerankerAdapter implements RerankerProvider {
  readonly providerName = 'hybrid-rrf';
  readonly modelName = 'bm25-vector-rrf-v1';

  async rerank(query: string, candidates: RerankCandidate[], topN: number): Promise<RerankResult> {
    const start = Date.now();
    const queryTerms = this.tokenize(query);

    const scored = candidates.map((candidate) => {
      const docTerms = new Set(this.tokenize(candidate.content));
      let overlapCount = 0;
      for (const term of queryTerms) {
        if (docTerms.has(term)) overlapCount += 1;
      }
      const lexicalScore = queryTerms.length > 0 ? overlapCount / queryTerms.length : 0;
      const phraseBonus = candidate.content.toLowerCase().includes(query.toLowerCase().trim())
        ? 0.25
        : 0;
      const combinedScore = Number(
        (candidate.vectorScore * 0.65 + lexicalScore * 0.3 + phraseBonus).toFixed(4),
      );
      return { chunkId: candidate.chunkId, score: combinedScore };
    });

    scored.sort((a, b) => b.score - a.score);
    const items = scored.slice(0, topN).map((entry, idx) => ({
      chunkId: entry.chunkId,
      score: entry.score,
      rank: idx + 1,
    }));

    return {
      items,
      provider: this.providerName,
      model: this.modelName,
      latencyMs: Date.now() - start,
    };
  }

  private tokenize(text: string): string[] {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2);
  }
}
