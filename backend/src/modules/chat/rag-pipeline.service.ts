import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/types/auth-context.js';
import type { LlmUsage } from '../../shared/interfaces/llm.interface.js';
import type { CachedCitation } from '../caching/exact-response.cache.js';
import { PromptPrefixBuilder } from '../caching/prompt-prefix.helper.js';
import { normalizeQueryText } from '../caching/redis-cache.store.js';
import { ConversationsService } from '../conversations/conversations.service.js';
import { LlmProviderFactory } from '../llm/llm-provider.factory.js';
import { RerankedRetrievalService } from '../retrieval/reranked-retrieval.service.js';
import { RetrievalService } from '../retrieval/retrieval.service.js';
import { TenantsService } from '../tenants/tenants.service.js';
import type { ChatAskDto } from './chat.dto.js';
import { RagCacheCoordinator } from './rag-cache-coordinator.service.js';
import { RagResponsePersisterService } from './rag-response-persister.service.js';

export type ChatStreamEvent =
  | {
      type: 'meta';
      conversationId: string;
      cacheHitType: string | null;
      citations: CachedCitation[];
      provider: string;
      model: string;
    }
  | { type: 'delta'; delta: string }
  | {
      type: 'done';
      conversationId: string;
      messageId: string;
      cacheHitType: string | null;
      usage: LlmUsage;
      latencyMs: number;
    };

@Injectable()
export class RagPipelineService {
  constructor(
    private readonly tenantsService: TenantsService,
    private readonly conversationsService: ConversationsService,
    private readonly cacheCoordinator: RagCacheCoordinator,
    private readonly retrievalService: RetrievalService,
    private readonly rerankedService: RerankedRetrievalService,
    private readonly promptBuilder: PromptPrefixBuilder,
    private readonly llmFactory: LlmProviderFactory,
    private readonly persister: RagResponsePersisterService,
  ) {}

  async *streamAnswer(
    user: AuthenticatedUser,
    dto: ChatAskDto,
    signal?: AbortSignal,
  ): AsyncGenerator<ChatStreamEvent, void, unknown> {
    const start = Date.now();
    const normalizedQuestion = normalizeQueryText(dto.question);
    const conversation = await this.conversationsService.getOrCreate(
      user,
      dto.conversationId,
      dto.question,
    );

    const [history, settings, corpusVersion] = await Promise.all([
      this.conversationsService.getTokenBudgetHistory(conversation.id),
      this.tenantsService.getSettings(user.tenantId),
      this.tenantsService.getCorpusVersion(user.tenantId),
    ]);

    await this.conversationsService.recordMessage({
      conversationId: conversation.id,
      tenantId: user.tenantId,
      role: 'user',
      content: dto.question,
    });

    const bypass = dto.bypassCache || !settings.cache_enabled;
    const cacheCtx = this.cacheCoordinator.buildContext({
      user,
      settings,
      corpusVersion,
      question: dto.question,
      history,
      documentIds: dto.documentIds,
    });

    const exactHit = await this.cacheCoordinator.checkExact(cacheCtx, user, bypass);
    if (exactHit) {
      yield* this.persister.emitCachedAnswer(
        conversation.id,
        user.tenantId,
        'exact_response',
        exactHit,
        start,
      );
      return;
    }

    const { queryEmbedding, semanticHit } =
      await this.cacheCoordinator.resolveQueryEmbeddingAndSemanticCache({
        user,
        settings,
        ctx: cacheCtx,
        question: dto.question,
        hasHistory: history.length > 0,
        bypass,
      });

    if (semanticHit) {
      yield* this.persister.emitCachedAnswer(
        conversation.id,
        user.tenantId,
        'semantic_response',
        semanticHit,
        start,
      );
      return;
    }

    const retrieval = await this.retrievalService.retrieve({
      tenantId: user.tenantId,
      permissionScopeHash: cacheCtx.permissionScopeHash,
      corpusVersion,
      query: normalizedQuestion,
      queryEmbedding,
      topK: settings.top_k,
      similarityThreshold: settings.similarity_threshold,
      documentIds: dto.documentIds,
      bypassCache: bypass,
    });

    const reranked = await this.rerankedService.rerank({
      tenantId: user.tenantId,
      userId: user.userId,
      query: normalizedQuestion,
      candidates: retrieval.chunks,
      rerankerProvider: settings.reranker_provider,
      topN: settings.rerank_top_n,
      bypassCache: bypass,
    });

    const citations: CachedCitation[] = reranked.chunks.map((c, idx) => ({
      documentId: c.documentId,
      documentTitle: c.documentTitle,
      chunkId: c.chunkId,
      score: Number(c.score.toFixed(4)),
      snippet: c.content.slice(0, 260),
      rank: idx + 1,
    }));

    const llm = this.llmFactory.create(settings.llm_provider, settings.llm_model);
    const messages = this.promptBuilder.buildMessages({
      question: dto.question,
      contextChunks: reranked.chunks,
      conversationHistory: history,
      conversationSummary: conversation.summary,
      supportsPromptCaching: llm.supportsPromptCaching,
    });

    yield {
      type: 'meta',
      conversationId: conversation.id,
      cacheHitType: null,
      citations,
      provider: llm.providerName,
      model: settings.llm_model,
    };

    let fullAnswer = '';
    let finalUsage: LlmUsage = {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      estimatedCostUsd: 0,
    };

    for await (const chunk of llm.stream(messages, {
      model: settings.llm_model,
      promptCacheKey: `${user.tenantId}:${cacheCtx.promptVersion}`,
      signal,
    })) {
      if (chunk.type === 'delta' && chunk.delta) {
        fullAnswer += chunk.delta;
        yield { type: 'delta', delta: chunk.delta };
      } else if (chunk.type === 'done' && chunk.usage) {
        finalUsage = chunk.usage;
      }
    }

    const latencyMs = Date.now() - start;
    const messageId = await this.persister.persistGeneratedResponse({
      user,
      conversationId: conversation.id,
      question: dto.question,
      answer: fullAnswer,
      provider: llm.providerName,
      settings,
      usage: finalUsage,
      latencyMs,
      citations,
      cacheCtx,
      queryEmbedding,
      hasHistory: history.length > 0,
    });

    yield {
      type: 'done',
      conversationId: conversation.id,
      messageId,
      cacheHitType: null,
      usage: finalUsage,
      latencyMs,
    };
  }
}
