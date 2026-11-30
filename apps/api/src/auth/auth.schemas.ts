import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(1).max(200),
});
export type LoginBody = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(10, 'Mínimo 10 caracteres').max(200),
  businessName: z.string().trim().min(2).max(160),
  country: z.string().trim().length(2).toUpperCase().default('AR'),
  planSlug: z.string().trim().min(1).max(60),
});
export type RegisterBody = z.infer<typeof registerSchema>;
