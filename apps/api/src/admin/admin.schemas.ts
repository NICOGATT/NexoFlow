import { z } from 'zod';
import { newPasswordSchema } from '../auth/auth.schemas.js';

export const linkAutomationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional(),
  n8nWorkflowId: z.string().trim().min(1).max(100),
  minutesSavedPerRun: z.number().int().min(0).max(600).default(0),
  outcomeLabel: z.string().trim().max(60).optional(),
});
export type LinkAutomation = z.infer<typeof linkAutomationSchema>;

export const updateAutomationSchema = z
  .object({
    status: z.enum(['ACTIVE', 'PAUSED']),
    name: z.string().trim().min(2).max(120),
    minutesSavedPerRun: z.number().int().min(0).max(600),
    outcomeLabel: z.string().trim().max(60).nullable(),
  })
  .partial();
export type UpdateAutomation = z.infer<typeof updateAutomationSchema>;

export const updateOrgSchema = z
  .object({ internalNotes: z.string().max(5000).nullable(), logoUrl: z.string().url().max(500).nullable() })
  .partial();
export type UpdateOrg = z.infer<typeof updateOrgSchema>;

export const resetPasswordSchema = z.object({ password: newPasswordSchema });
export type ResetPassword = z.infer<typeof resetPasswordSchema>;

export const idSchema = z.string().min(1).max(40);

export const setWorkflowActiveSchema = z.object({ active: z.boolean() });
export type SetWorkflowActive = z.infer<typeof setWorkflowActiveSchema>;

/** Los ids de n8n son letras y números (p. ej. 0fNt6V6E5zl4lwLy): nada que se pueda colar en la URL. */
export const workflowIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

/** Montos en centavos (14900 = USD 149). Stripe no acepta menos de 50. */
export const updatePlanSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    tagline: z.string().trim().max(160).nullable(),
    features: z.array(z.string().trim().min(1).max(160)).max(15),
    setupAmount: z.number().int().min(0).max(10_000_000),
    monthlyAmount: z.number().int().min(50).max(10_000_000),
    automationLimit: z.number().int().min(1).max(1000),
    isPublic: z.boolean(),
  })
  .partial();
export type UpdatePlan = z.infer<typeof updatePlanSchema>;
