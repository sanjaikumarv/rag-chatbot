import { z } from 'zod';

export const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
});

export const renameConversationSchema = z.object({
  title: z.string().trim().min(1).max(200),
});

export const listMessagesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  before: z.string().datetime().optional(),
});

export type CreateConversationDto = z.infer<typeof createConversationSchema>;
export type RenameConversationDto = z.infer<typeof renameConversationSchema>;
export type ListMessagesQueryDto = z.infer<typeof listMessagesQuerySchema>;
