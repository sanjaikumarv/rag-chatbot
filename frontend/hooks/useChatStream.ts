'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getApiBaseUrl } from '@/lib/api-client';
import type { ChatMessageItem, CitationItem } from '@/types/api';

export function useChatStream(params: {
  token: string | null;
  conversationId?: string;
  onConversationsChanged: () => Promise<void>;
  setMessages: React.Dispatch<React.SetStateAction<ChatMessageItem[]>>;
}) {
  const router = useRouter();
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const { token, conversationId, onConversationsChanged, setMessages } = params;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const stop = () => abortRef.current?.abort();

  const sendQuestion = async (questionText: string) => {
    if (!token || !questionText.trim() || streaming) return;
    setError(null);
    setLastFailedQuestion(null);
    setStreaming(true);

    const userMsgId = `local-user-${Date.now()}`;
    const assistantMsgId = `local-assistant-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: 'user', content: questionText },
      { id: assistantMsgId, role: 'assistant', content: '' },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    let targetConvId = conversationId;

    try {
      const response = await fetch(`${getApiBaseUrl()}/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ conversationId, question: questionText }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`Chat request failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const dataLine = frame.split('\n').find((line) => line.startsWith('data:'));
          if (!dataLine) continue;
          const evt = JSON.parse(dataLine.slice(5).trim()) as {
            type: string;
            conversationId?: string;
            cacheHitType?: string | null;
            citations?: CitationItem[];
            delta?: string;
            latencyMs?: number;
            message?: string;
          };

          if (evt.type === 'meta') {
            targetConvId = evt.conversationId ?? targetConvId;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, cache_hit_type: evt.cacheHitType, citations: evt.citations ?? [] }
                  : m,
              ),
            );
          } else if (evt.type === 'delta' && evt.delta) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, content: m.content + evt.delta } : m,
              ),
            );
          } else if (evt.type === 'done') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, latency_ms: evt.latencyMs } : m,
              ),
            );
          } else if (evt.type === 'error') {
            throw new Error(evt.message ?? 'Streaming error');
          }
        }
      }

      await onConversationsChanged();
      if (!conversationId && targetConvId) {
        router.replace(`/chat/${targetConvId}`);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Failed to stream response');
        setLastFailedQuestion(questionText);
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  return { streaming, error, lastFailedQuestion, sendQuestion, stop };
}
