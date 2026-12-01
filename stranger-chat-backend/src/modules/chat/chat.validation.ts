import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const conversationIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid conversation identifier'),
});

export const messagesQuerySchema = z.object({
  cursor: z.string().regex(objectIdRegex).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const socketSendMessageSchema = z.object({
  conversationId: z.string().regex(objectIdRegex, 'Invalid conversationId'),
  clientMessageId: z.string().trim().min(8).max(64),
  content: z
    .string()
    .transform((v) => v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim())
    .refine((v) => v.length >= 1, 'Message cannot be empty')
    .refine((v) => v.length <= 2000, 'Message cannot exceed 2000 characters'),
});

export const socketTypingSchema = z.object({
  conversationId: z.string().regex(objectIdRegex, 'Invalid conversationId'),
});

export const socketLeaveSchema = z.object({
  conversationId: z.string().regex(objectIdRegex, 'Invalid conversationId'),
  findNext: z.boolean().optional().default(false),
});