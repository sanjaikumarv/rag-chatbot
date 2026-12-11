import { z } from 'zod';

export const updateTenantSettingsSchema = z.object({
  llm_provider: z.enum(['openai', 'anthropic', 'ollama', 'mock']).optional(),
  llm_model: z.string().min(1).max(120).optional(),
  embedding_provider: z.enum(['openai', 'ollama', 'local-deterministic']).optional(),
  embedding_model: z.string().min(1).max(120).optional(),
  reranker_provider: z.enum(['hybrid-rrf', 'cohere', 'jina']).optional(),
  top_k: z.number().int().min(1).max(50).optional(),
  similarity_threshold: z.number().min(0).max(1).optional(),
  rerank_top_n: z.number().int().min(1).max(25).optional(),
  cache_enabled: z.boolean().optional(),
  semantic_cache_threshold: z.number().min(0.5).max(1).optional(),
  exact_cache_ttl_sec: z.number().int().min(10).max(604800).optional(),
  semantic_cache_ttl_sec: z.number().int().min(10).max(604800).optional(),
});

export const inviteMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(['ADMIN', 'MEMBER', 'VIEWER']),
});

export type UpdateTenantSettingsDto = z.infer<typeof updateTenantSettingsSchema>;
export type InviteMemberDto = z.infer<typeof inviteMemberSchema>;
