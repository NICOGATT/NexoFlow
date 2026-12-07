import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

export const envSchema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().int().default(4000),
  APP_URL: z.string().url().default('http://localhost:3000'),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET necesita al menos 32 caracteres'),
  COOKIE_SECURE: bool,
  COOKIE_DOMAIN: z.string().optional(),
  STRIPE_SECRET_KEY: z.string().optional().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().optional().default(''),
  N8N_URL: z.string().url().default('http://localhost:5678'),
  N8N_API_KEY: z.string().optional().default(''),
  N8N_SYNC_SECONDS: z.coerce.number().int().min(5).default(30),
  // Bot de turnos por cliente. Al registrarse, el portal copia en n8n el workflow plantilla
  // (N8N_BOT_TEMPLATE_ID) con los datos del negocio. Sin plantilla, no se crea ningún bot.
  N8N_BOT_TEMPLATE_ID: z.string().optional(),
  GRACE_DAYS: z.coerce.number().int().min(0).default(7),
  // Días de prueba gratis desde el alta. 0 = sin prueba: el alta pide pagar.
  TRIAL_DAYS: z.coerce.number().int().min(0).default(7),
  // Evolution API: cada negocio conecta su WhatsApp escaneando un QR. Sin URL ni clave, la pantalla avisa que no está disponible.
  EVOLUTION_URL: z.string().url().optional(),
  EVOLUTION_API_KEY: z.string().optional().default(''),
  // Bot de turnos por cliente. Al registrarse, el portal copia en n8n el workflow plantilla
  // (N8N_BOT_TEMPLATE_ID) con los datos del negocio. Sin plantilla, no se crea ningún bot.
  N8N_BOT_TEMPLATE_ID: z.string().optional(),
  // n8n tal como lo ve Evolution (para mandarle los mensajes). En la misma red de Docker: http://n8n_local:5678
  N8N_WEBHOOK_URL: z.string().url().default('http://n8n_local:5678'),
  // Esta API tal como la ve n8n (el bot lee de acá servicios y horarios).
  BOT_PORTAL_URL: z.string().url().default('http://host.docker.internal:4000'),
  // Evolution tal como la ve n8n (el bot responde por acá).
  BOT_EVOLUTION_URL: z.string().url().default('http://evolution_api:8080'),
  TIMEZONE: z.string().default('America/Argentina/Buenos_Aires'),
  DEMO_SIMULATOR: bool,
  // Mails (link para restablecer la contraseña). "log" solo los escribe en la consola: para desarrollo.
  MAIL_TRANSPORT: z.enum(['log', 'smtp', 'resend']).default('log'),
  MAIL_FROM: z.string().default('NexoFlow <no-reply@nexoflow.local>'),
  // smtp://usuario:contraseña@smtp.gmail.com:587 (con Gmail, una "contraseña de aplicación").
  SMTP_URL: z.string().optional().default(''),
  RESEND_API_KEY: z.string().optional().default(''),
}).superRefine((env, ctx) => {
  if (env.MAIL_TRANSPORT === 'smtp' && !env.SMTP_URL) {
    ctx.addIssue({ code: 'custom', path: ['SMTP_URL'], message: 'hace falta con MAIL_TRANSPORT=smtp' });
  }
  if (env.MAIL_TRANSPORT === 'resend' && !env.RESEND_API_KEY) {
    ctx.addIssue({ code: 'custom', path: ['RESEND_API_KEY'], message: 'hace falta con MAIL_TRANSPORT=resend' });
  }
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Variables de entorno inválidas:\n${issues}`);
  }
  return parsed.data;
}
