'use client';

import { useEffect, useRef } from 'react';
import { Zap } from 'lucide-react';
import type { ChatMessageItem } from '@/types/api';
import { CitationsPanel } from './CitationsPanel';
import { MarkdownMessage } from './MarkdownMessage';

export function ChatMessageList({
  messages,
  streaming,
}: {
  messages: ChatMessageItem[];
  streaming: boolean;
}) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-6">
      {messages.length === 0 ? (
        <div className="mx-auto mt-20 max-w-lg text-center">
          <h2 className="text-xl font-semibold text-white">Ask your Knowledge Base</h2>
          <p className="mt-2 text-sm text-slate-400">
            Questions are answered using semantic retrieval, reranking, multi-layer caching, and
            verified citations.
          </p>
        </div>
      ) : (
        messages.map((msg) => (
          <div
            key={msg.id}
            className={`mx-auto max-w-3xl rounded-xl border p-4 ${
              msg.role === 'user'
                ? 'border-indigo-500/30 bg-indigo-950/30 text-slate-100'
                : 'border-slate-800 bg-slate-900/70 text-slate-200'
            }`}
          >
            <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
              <span className="font-semibold uppercase tracking-wider">
                {msg.role === 'user' ? 'You' : 'Assistant'}
              </span>
              <div className="flex items-center gap-2">
                {msg.cache_hit_type && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
                    <Zap className="h-3 w-3" />
                    {msg.cache_hit_type}
                  </span>
                )}
                {typeof msg.latency_ms === 'number' && <span>{msg.latency_ms}ms</span>}
              </div>
            </div>
            {msg.role === 'user' ? (
              <p className="whitespace-pre-wrap text-sm">{msg.content}</p>
            ) : (
              <>
                <MarkdownMessage content={msg.content || (streaming ? 'Thinking...' : '')} />
                {msg.citations && <CitationsPanel citations={msg.citations} />}
              </>
            )}
          </div>
        ))
      )}
      <div ref={bottomRef} />
    </div>
  );
}
