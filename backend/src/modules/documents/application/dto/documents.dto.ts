import { z } from 'zod';

export const uploadDocumentBodySchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  priority: z.coerce.number().int().min(1).max(10).default(5),
});

export const listDocumentsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type UploadDocumentBodyDto = z.infer<typeof uploadDocumentBodySchema>;
export type ListDocumentsQueryDto = z.infer<typeof listDocumentsQuerySchema>;
