import { Injectable } from '@nestjs/common';
import {
  buildTextChunk,
  type ChunkingOptions,
  type ChunkingStrategy,
  type TextChunk,
} from './chunking.interface.js';

@Injectable()
export class RecursiveChunkingStrategy implements ChunkingStrategy {
  readonly strategyName = 'recursive-char-v1';

  chunk(text: string, options?: Partial<ChunkingOptions>): TextChunk[] {
    const chunkSize = Math.max(200, options?.chunkSize ?? 1000);
    const chunkOverlap = Math.min(Math.floor(chunkSize / 2), options?.chunkOverlap ?? 150);
    const cleaned = text.trim();
    if (!cleaned) return [];

    const segments = this.splitRecursive(cleaned, chunkSize, ['\n\n', '\n', '. ', ' ']);
    const chunks: TextChunk[] = [];
    let current = '';

    for (const seg of segments) {
      const candidate = current ? `${current}\n\n${seg}` : seg;
      if (candidate.length <= chunkSize) {
        current = candidate;
      } else {
        if (current) {
          chunks.push(buildTextChunk(chunks.length, current, { strategy: this.strategyName }));
          const overlapTail = current.slice(Math.max(0, current.length - chunkOverlap)).trim();
          current = overlapTail ? `${overlapTail} ${seg}` : seg;
        } else {
          chunks.push(buildTextChunk(chunks.length, seg, { strategy: this.strategyName }));
          current = '';
        }
      }
    }

    if (current.trim().length > 0) {
      chunks.push(buildTextChunk(chunks.length, current, { strategy: this.strategyName }));
    }

    return chunks;
  }

  private splitRecursive(text: string, maxSize: number, separators: string[]): string[] {
    if (text.length <= maxSize || separators.length === 0) {
      return this.hardSlice(text, maxSize);
    }

    const [sep, ...rest] = separators;
    const parts = text.split(sep).map((p) => p.trim()).filter(Boolean);
    if (parts.length <= 1) {
      return this.splitRecursive(text, maxSize, rest);
    }

    const out: string[] = [];
    for (const part of parts) {
      if (part.length <= maxSize) {
        out.push(part);
      } else {
        out.push(...this.splitRecursive(part, maxSize, rest));
      }
    }
    return out;
  }

  private hardSlice(text: string, maxSize: number): string[] {
    if (text.length <= maxSize) return [text];
    const slices: string[] = [];
    for (let i = 0; i < text.length; i += maxSize) {
      slices.push(text.slice(i, i + maxSize));
    }
    return slices;
  }
}
