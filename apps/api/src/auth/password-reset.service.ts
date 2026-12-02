import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { html, Mailer } from '@nestjs/mail';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

export const RESET_MINUTES = 30;

/** Huella del hash actual: el link deja de valer en cuanto la contraseña cambia, así sirve una sola vez. */
export function passwordFingerprint(passwordHash: string): string {
  return createHash('sha256').update(passwordHash).digest('base64url').slice(0, 22);
}

/**
 * "¿Olvidaste tu contraseña?": manda por mail un link con un token firmado que vence en
 * RESET_MINUTES. No se guarda nada en la base: el token lleva el usuario y la huella de su
 * contraseña, y se firma con una clave propia, así nunca sirve como sesión (ni al revés).
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);
  private readonly secret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly auth: AuthService,
    private readonly mailer: Mailer,
    private readonly config: ConfigService<Env, true>,
  ) {
    this.secret = createHmac('sha256', config.get('JWT_SECRET', { infer: true })).update('nexoflow:password-reset').digest('base64url');
  }

  /**
   * Responde igual exista o no el email, y sin esperar al mail: ni la respuesta ni el tiempo
   * dicen qué emails tienen cuenta.
   */
  requestReset(email: string): void {
    void this.sendResetMail(email).catch((err: unknown) =>
      this.logger.error(`No se pudo mandar el mail para restablecer la contraseña: ${(err as Error).message}`),
    );
  }

  /** Para tests: arma y manda el mail esperando el resultado. */
  async sendResetMail(email: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true, passwordHash: true } });
    if (!user) return false;

    const token = await this.jwt.signAsync(
      { sub: user.id, pwf: passwordFingerprint(user.passwordHash) },
      { secret: this.secret, expiresIn: `${RESET_MINUTES}m`, algorithm: 'HS256' },
    );
    // El token va después de "#": el navegador no lo manda al servidor ni a otros sitios.
    const link = `${this.config.get('APP_URL', { infer: true })}/restablecer#t=${token}`;
    await this.mailer.send({
      to: { name: user.name, address: user.email },
      subject: 'Restablecé tu contraseña de NexoFlow',
      html: html`<div style="font-family:system-ui,sans-serif;max-width:480px;margin:auto;color:#0b2e63">
        <h2>Hola ${user.name}</h2>
        <p>Pediste restablecer la contraseña de tu panel de NexoFlow. Tocá el botón para elegir una nueva:</p>
        <p><a href="${link}" style="display:inline-block;background:#22d3ee;color:#040b1a;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">Elegir contraseña nueva</a></p>
        <p style="font-size:13px;color:#6a83a6">El link vence en ${RESET_MINUTES} minutos y sirve una sola vez. Si no lo pediste, ignorá este mail: tu contraseña sigue igual.</p>
      </div>`,
      text: `Hola ${user.name}\n\nPara elegir una contraseña nueva entrá a este link (vence en ${RESET_MINUTES} minutos y sirve una sola vez):\n${link}\n\nSi no lo pediste, ignorá este mail: tu contraseña sigue igual.`,
    });
    return true;
  }

  /** Pone la contraseña nueva y devuelve una sesión. Las sesiones anteriores quedan cerradas. */
  async resetPassword(token: string, password: string): Promise<string> {
    const invalid = () => new BadRequestException('El link venció o ya se usó. Pedí uno nuevo.');
    let payload: { sub: string; pwf: string };
    try {
      payload = await this.jwt.verifyAsync(token, { secret: this.secret, algorithms: ['HS256'] });
    } catch {
      throw invalid();
    }
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, passwordHash: true } });
    if (!user || !sameString(passwordFingerprint(user.passwordHash), payload.pwf)) throw invalid();

    await this.auth.setPassword(user.id, password);
    return this.jwt.signAsync({ sub: user.id });
  }
}

function sameString(a: string, b: unknown): boolean {
  if (typeof b !== 'string' || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
