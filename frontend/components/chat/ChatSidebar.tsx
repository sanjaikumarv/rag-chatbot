'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react';
import type { ConversationItem } from '@/types/api';

interface ChatSidebarProps {
  conversations: ConversationItem[];
  activeId?: string;
  onCreate: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
}

export function ChatSidebar({
  conversations,
  activeId,
  onCreate,
  onRename,
  onDelete,
}: ChatSidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  return (
    <div className="flex h-full w-64 shrink-0 flex-col border-r border-slate-800 bg-slate-900/50">
      <div className="border-b border-slate-800 p-3">
        <button
          type="button"
          onClick={onCreate}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          New Conversation
        </button>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto p-2">
        {conversations.length === 0 ? (
          <p className="px-2 py-4 text-center text-xs text-slate-500">No conversations yet</p>
        ) : (
          conversations.map((conv) => {
            const active = conv.id === activeId;
            return (
              <div
                key={conv.id}
                className={`group flex items-center justify-between rounded-lg px-2.5 py-2 text-xs ${
                  active
                    ? 'bg-indigo-600/20 text-indigo-200 border border-indigo-500/30'
                    : 'text-slate-300 hover:bg-slate-800/70'
                }`}
              >
                {editingId === conv.id ? (
                  <div className="flex flex-1 items-center gap-1">
                    <input
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      className="w-full rounded border border-slate-600 bg-slate-950 px-1.5 py-0.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (draftTitle.trim()) onRename(conv.id, draftTitle.trim());
                        setEditingId(null);
                      }}
                      className="text-emerald-400"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <Link
                      href={`/chat/${conv.id}`}
                      className="flex min-w-0 flex-1 items-center gap-2"
                    >
                      <MessageSquare className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{conv.title}</span>
                    </Link>
                    <div className="hidden items-center gap-1 group-hover:flex">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(conv.id);
                          setDraftTitle(conv.title);
                        }}
                        className="p-1 text-slate-400 hover:text-white"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(conv.id)}
                        className="p-1 text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
