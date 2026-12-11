'use client';

import { useParams } from 'next/navigation';
import { AppShell } from '@/components/shared/AppShell';
import { ChatView } from '@/components/chat/ChatView';

export default function ChatConversationPage() {
  const params = useParams<{ id: string }>();
  return (
    <AppShell>
      <ChatView conversationId={params.id} />
    </AppShell>
  );
}
