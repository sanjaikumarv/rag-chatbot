import { z } from 'zod';

export const chatAskSchema = z.object({
  conversationId: z.string().uuid().optional(),
  question: z.string().trim().min(1).max(4000),
  documentIds: z.array(z.string().uuid()).max(20).optional(),
  bypassCache: z.boolean().optional().default(false),
});

export type ChatAskDto = z.infer<typeof chatAskSchema>;
