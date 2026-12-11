import { RecursiveChunkingStrategy } from './recursive-chunking.strategy.js';

describe('RecursiveChunkingStrategy', () => {
  const strategy = new RecursiveChunkingStrategy();

  it('returns empty array for whitespace-only input', () => {
    expect(strategy.chunk('   \n\n  ')).toEqual([]);
  });

  it('splits large text into overlapping deterministic chunks with hashes', () => {
    const paragraph = 'Retrieval augmented generation improves factual accuracy. '.repeat(25);
    const fullText = `${paragraph}\n\n${paragraph}\n\n${paragraph}`;
    const chunks = strategy.chunk(fullText, { chunkSize: 300, chunkOverlap: 50 });

    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0].chunkIndex).toBe(0);
    expect(chunks[1].chunkIndex).toBe(1);
    expect(chunks[0].contentHash).toHaveLength(64);
    expect(chunks[0].tokenCount).toBeGreaterThan(0);
  });
});
