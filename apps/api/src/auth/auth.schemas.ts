import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(1).max(200),
});
export type LoginBody = z.infer<typeof loginSchema>;

/** Misma regla en el alta, el cambio de contraseña y el reseteo que hace el admin. */
export const newPasswordSchema = z.string().min(10, 'Mínimo 10 caracteres').max(200);

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(200),
  password: newPasswordSchema,
  businessName: z.string().trim().min(2).max(160),
  country: z.string().trim().length(2).toUpperCase().default('AR'),
  planSlug: z.string().trim().min(1).max(60),
});
export type RegisterBody = z.infer<typeof registerSchema>;

export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1).max(200), newPassword: newPasswordSchema })
  .refine((b) => b.currentPassword !== b.newPassword, {
    message: 'La nueva contraseña tiene que ser distinta de la actual',
    path: ['newPassword'],
  });
export type ChangePasswordBody = z.infer<typeof changePasswordSchema>;

export const forgotPasswordSchema = z.object({ email: z.string().trim().toLowerCase().email().max(200) });
export type ForgotPasswordBody = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({ token: z.string().min(1).max(1000), password: newPasswordSchema });
export type ResetPasswordBody = z.infer<typeof resetPasswordSchema>;
