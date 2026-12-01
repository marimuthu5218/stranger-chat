import { z } from 'zod';

const interestTagSchema = z
  .string()
  .trim()
  .min(2)
  .max(24)
  .regex(/^[a-zA-Z0-9\s-]+$/)
  .transform((val) => val.toLowerCase());

export const ageVerificationSchema = z.object({
  birthYear: z.coerce.number().int().min(1900).max(new Date().getUTCFullYear()),
  birthMonth: z.coerce.number().int().min(1).max(12),
  birthDay: z.coerce.number().int().min(1).max(31),
  guidelinesAccepted: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the 18+ Community Guidelines to continue' }),
  }),
  guidelinesVersion: z.string().trim().min(1).max(16),
});

export const createGuestSchema = z.object({
  ageAssuranceToken: z.string().min(20),
  nickname: z.string().trim().min(2).max(24).regex(/^[a-zA-Z0-9 _-]+$/).optional(),
  interests: z.array(interestTagSchema).max(10).optional().default([]),
  language: z.string().trim().toLowerCase().regex(/^[a-z]{2}(-[a-z]{2})?$/).optional().default('en'),
});