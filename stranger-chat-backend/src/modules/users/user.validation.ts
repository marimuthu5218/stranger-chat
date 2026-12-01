import { z } from 'zod';

const interestTagSchema = z
  .string()
  .trim()
  .min(2)
  .max(24)
  .regex(/^[a-zA-Z0-9\s-]+$/)
  .transform((val) => val.toLowerCase());

export const updateProfileSchema = z
  .object({
    nickname: z.string().trim().min(2).max(24).regex(/^[a-zA-Z0-9 _-]+$/).optional(),
    avatarSeed: z.string().trim().min(4).max(64).regex(/^[a-zA-Z0-9_-]+$/).optional(),
    interests: z.array(interestTagSchema).max(10).optional(),
    language: z.string().trim().toLowerCase().regex(/^[a-z]{2}(-[a-z]{2})?$/).optional(),
    privacySettings: z
      .object({
        allowVideoCalls: z.boolean().optional(),
        showTypingIndicator: z.boolean().optional(),
        soundNotifications: z.boolean().optional(),
      })
      .optional(),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;