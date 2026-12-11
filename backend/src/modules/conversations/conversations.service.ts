import { Injectable } from '@nestjs/common';
import { EntityNotFoundException } from '../../common/exceptions/app.exception.js';
import type { AuthenticatedUser } from '../../common/types/auth-context.js';
import type { CachedCitation } from '../caching/exact-response.cache.js';
import {
  ConversationsRepository,
  type ConversationRow,
} from './conversations.repository.js';

@Injectable()
export class ConversationsService {
  constructor(private readonly repo: ConversationsRepository) {}

  create(user: AuthenticatedUser, title?: string): Promise<ConversationRow> {
    return this.repo.create(user.tenantId, user.userId, title ?? 'New Conversation');
  }

  list(user: AuthenticatedUser): Promise<ConversationRow[]> {
    return this.repo.list(user.tenantId, user.userId);
  }

  async getWithMessages(
    user: AuthenticatedUser,
    conversationId: string,
    limit = 50,
    before?: string,
  ) {
    const conv = await this.repo.findById(user.tenantId, user.userId, conversationId);
    if (!conv) throw new EntityNotFoundException('Conversation', conversationId);
    const messages = await this.repo.listMessagesWithCitations(conversationId, limit, before);
    return { conversation: conv, messages };
  }

  async rename(user: AuthenticatedUser, conversationId: string, title: string) {
    const updated = await this.repo.rename(user.tenantId, user.userId, conversationId, title);
    if (!updated) throw new EntityNotFoundException('Conversation', conversationId);
    return updated;
  }

  async remove(user: AuthenticatedUser, conversationId: string) {
    const deleted = await this.repo.softDelete(user.tenantId, user.userId, conversationId);
    if (!deleted) throw new EntityNotFoundException('Conversation', conversationId);
    return { deleted: true, conversationId };
  }

  async getOrCreate(
    user: AuthenticatedUser,
    conversationId: string | undefined,
    firstQuestion: string,
  ): Promise<ConversationRow> {
    if (conversationId) {
      const existing = await this.repo.findById(user.tenantId, user.userId, conversationId);
      if (!existing) throw new EntityNotFoundException('Conversation', conversationId);
      return existing;
    }
    const autoTitle = firstQuestion.trim().slice(0, 60) || 'New Conversation';
    return this.repo.create(user.tenantId, user.userId, autoTitle);
  }

  async getTokenBudgetHistory(
    conversationId: string,
    tokenBudget = 2000,
    maxMessages = 8,
  ): Promise<Array<{ role: 'user' | 'assistant'; content: string }>> {
    const recent = await this.repo.listMessagesWithCitations(conversationId, maxMessages);
    const selected: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    let usedTokens = 0;

    for (let i = recent.length - 1; i >= 0; i--) {
      const msg = recent[i];
      if (msg.role === 'system') continue;
      const estTokens = msg.token_count || Math.ceil(msg.content.length / 4);
      if (usedTokens + estTokens > tokenBudget && selected.length > 0) {
        break;
      }
      usedTokens += estTokens;
      selected.unshift({ role: msg.role, content: msg.content });
    }
    return selected;
  }

  recordMessage(params: {
    conversationId: string;
    tenantId: string;
    role: 'user' | 'assistant';
    content: string;
    cacheHitType?: string | null;
    provider?: string | null;
    model?: string | null;
    latencyMs?: number | null;
    estimatedCostUsd?: number | null;
    citations?: CachedCitation[];
  }) {
    return this.repo.appendMessage({
      ...params,
      tokenCount: Math.max(1, Math.ceil(params.content.length / 4)),
    });
  }
}
