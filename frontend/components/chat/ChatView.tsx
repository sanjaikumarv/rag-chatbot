'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { RotateCcw, Send, Square } from 'lucide-react';
import { useChatStream } from '@/hooks/useChatStream';
import { apiFetch } from '@/lib/api-client';
import { useAuth } from '@/stores/auth-store';
import type { ChatMessageItem, ConversationItem } from '@/types/api';
import { ChatMessageList } from './ChatMessageList';
import { ChatSidebar } from './ChatSidebar';

export function ChatView({ conversationId }: { conversationId?: string }) {
  const router = useRouter();
  const { token } = useAuth();
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState('');

  const loadConversations = useCallback(async () => {
    if (!token) return;
    const list = await apiFetch<ConversationItem[]>('/conversations', { token });
    setConversations(list);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    apiFetch<ConversationItem[]>('/conversations', { token })
      .then((list) => {
        if (active) setConversations(list);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    if (!conversationId) {
      void Promise.resolve().then(() => {
        if (active) setMessages([]);
      });
      return () => {
        active = false;
      };
    }
    apiFetch<{ messages: ChatMessageItem[] }>(`/conversations/${conversationId}`, { token })
      .then((res) => {
        if (active) setMessages(res.messages);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [token, conversationId]);

  const { streaming, error, lastFailedQuestion, sendQuestion, stop } = useChatStream({
    token,
    conversationId,
    onConversationsChanged: loadConversations,
    setMessages,
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q) return;
    setInput('');
    void sendQuestion(q);
  };

  const handleNewChat = async () => {
    if (!token) return;
    const created = await apiFetch<ConversationItem>('/conversations', {
      method: 'POST',
      token,
      body: JSON.stringify({ title: 'New Conversation' }),
    });
    await loadConversations();
    router.push(`/chat/${created.id}`);
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)] md:h-screen">
      <ChatSidebar
        conversations={conversations}
        activeId={conversationId}
        onCreate={() => void handleNewChat()}
        onRename={(id, title) =>
          void apiFetch(`/conversations/${id}`, {
            method: 'PATCH',
            token,
            body: JSON.stringify({ title }),
          }).then(loadConversations)
        }
        onDelete={(id) =>
          void apiFetch(`/conversations/${id}`, { method: 'DELETE', token }).then(() => {
            void loadConversations();
            if (id === conversationId) router.push('/chat');
          })
        }
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <ChatMessageList messages={messages} streaming={streaming} />

        {error && (
          <div className="mx-auto mb-2 flex w-full max-w-3xl items-center justify-between rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-2 text-xs text-rose-300">
            <span>{error}</span>
            {lastFailedQuestion && (
              <button
                type="button"
                onClick={() => void sendQuestion(lastFailedQuestion)}
                className="flex items-center gap-1 rounded bg-rose-600 px-2.5 py-1 text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Retry
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="border-t border-slate-800 bg-slate-900/60 p-4">
          <div className="mx-auto flex max-w-3xl gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question about your uploaded documents..."
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
            {streaming ? (
              <button
                type="button"
                onClick={stop}
                className="flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-3 text-sm font-medium text-white hover:bg-rose-500"
              >
                <Square className="h-4 w-4" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
