import type { LlmUsage } from '../../../shared/interfaces/llm.interface.js';

export async function* readSseJsonEvents(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<{ event?: string; data: string }, void, unknown> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let currentEvent: string | undefined;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIdx = buffer.indexOf('\n');
      while (newlineIdx !== -1) {
        const line = buffer.slice(0, newlineIdx).replace(/\r$/, '');
        buffer = buffer.slice(newlineIdx + 1);

        if (line.startsWith('event:')) {
          currentEvent = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          const data = line.slice(5).trim();
          if (data.length > 0) {
            yield { event: currentEvent, data };
          }
        } else if (line === '') {
          currentEvent = undefined;
        }
        newlineIdx = buffer.indexOf('\n');
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export function estimateTokenCost(
  model: string,
  usage: Omit<LlmUsage, 'estimatedCostUsd'>,
): number {
  const isMini = model.includes('mini') || model.includes('haiku');
  const inputRate = isMini ? 0.15 / 1_000_000 : 2.5 / 1_000_000;
  const cachedRate = inputRate * 0.5;
  const outputRate = isMini ? 0.6 / 1_000_000 : 10.0 / 1_000_000;
  const billableInput = Math.max(0, usage.inputTokens - usage.cacheReadTokens);
  return Number(
    (
      billableInput * inputRate +
      usage.cacheReadTokens * cachedRate +
      usage.outputTokens * outputRate
    ).toFixed(8),
  );
}
