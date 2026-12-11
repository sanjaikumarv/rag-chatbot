import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/auth-context.js';
import type { LlmUsage } from '../../shared/interfaces/llm.interface.js';
import { UsageTrackerService } from '../analytics/usage-tracker.service.js';
import type { CachedCitation } from '../caching/exact-response.cache.js';
import { ConversationsService } from '../conversations/conversations.service.js';
import type { TenantSettingsRecord } from '../tenants/tenants.repository.js';
import type { ChatStreamEvent } from './rag-pipeline.service.js';
import { RagCacheCoordinator, type RagCacheContext } from './rag-cache-coordinator.service.js';

@Injectable()
export class RagResponsePersisterService {
  constructor(
    private readonly conversationsService: ConversationsService,
    private readonly usageTracker: UsageTrackerService,
    private readonly cacheCoordinator: RagCacheCoordinator,
  ) {}

  async *emitCachedAnswer(
    conversationId: string,
    tenantId: string,
    cacheHitType: string,
    cached: { answer: string; citations: CachedCitation[]; model: string; provider: string },
    start: number,
  ): AsyncGenerator<ChatStreamEvent, void, unknown> {
    yield {
      type: 'meta',
      conversationId,
      cacheHitType,
      citations: cached.citations,
      provider: cached.provider,
      model: cached.model,
    };
    yield { type: 'delta', delta: cached.answer };
    const latencyMs = Date.now() - start;
    const saved = await this.conversationsService.recordMessage({
      conversationId,
      tenantId,
      role: 'assistant',
      content: cached.answer,
      cacheHitType,
      provider: cached.provider,
      model: cached.model,
      latencyMs,
      estimatedCostUsd: 0,
      citations: cached.citations,
    });
    yield {
      type: 'done',
      conversationId,
      messageId: saved.id,
      cacheHitType,
      usage: {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        estimatedCostUsd: 0,
      },
      latencyMs,
    };
  }

  async persistGeneratedResponse(params: {
    user: AuthenticatedUser;
    conversationId: string;
    question: string;
    answer: string;
    provider: string;
    settings: TenantSettingsRecord;
    usage: LlmUsage;
    latencyMs: number;
    citations: CachedCitation[];
    cacheCtx: RagCacheContext;
    queryEmbedding: number[];
    hasHistory: boolean;
  }): Promise<string> {
    const saved = await this.conversationsService.recordMessage({
      conversationId: params.conversationId,
      tenantId: params.user.tenantId,
      role: 'assistant',
      content: params.answer,
      provider: params.provider,
      model: params.settings.llm_model,
      latencyMs: params.latencyMs,
      estimatedCostUsd: params.usage.estimatedCostUsd,
      citations: params.citations,
    });

    await this.usageTracker.record({
      tenantId: params.user.tenantId,
      userId: params.user.userId,
      operation: 'llm',
      provider: params.provider,
      model: params.settings.llm_model,
      inputTokens: params.usage.inputTokens,
      outputTokens: params.usage.outputTokens,
      cacheReadTokens: params.usage.cacheReadTokens,
      cacheWriteTokens: params.usage.cacheWriteTokens,
      estimatedCostUsd: params.usage.estimatedCostUsd,
      latencyMs: params.latencyMs,
      cacheHit: false,
    });

    await this.cacheCoordinator.storeEligibleResponses({
      user: params.user,
      settings: params.settings,
      ctx: params.cacheCtx,
      question: params.question,
      queryEmbedding: params.queryEmbedding,
      answer: params.answer,
      citations: params.citations,
      provider: params.provider,
      hasHistory: params.hasHistory,
    });

    return saved.id;
  }
}
