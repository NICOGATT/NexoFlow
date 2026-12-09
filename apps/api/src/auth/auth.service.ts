import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import type { Env } from '../config/env.js';
import { EventsService } from '../events/events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ChangePasswordBody, LoginBody, RegisterBody } from './auth.schemas.js';
import type { AuthUser } from './auth.types.js';

@Injectable()
export class AuthService implements OnModuleInit {
  /** Hash de relleno: un email que no existe tarda lo mismo que una contraseña equivocada. */
  private dummyHash = '';

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
    private readonly events: EventsService,
  ) {}

  async onModuleInit() {
    this.dummyHash = await argon2.hash('nexoflow-dummy-password');
  }

  async login(body: LoginBody): Promise<string> {
    const user = await this.prisma.user.findUnique({ where: { email: body.email } });
    const ok = await argon2.verify(user?.passwordHash ?? this.dummyHash, body.password).catch(() => false);
    if (!user || !ok) throw new UnauthorizedException('Email o contraseña incorrectos');

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return this.jwt.signAsync({ sub: user.id });
  }

  /**
   * Alta self-service: crea la organización y su dueño. Con TRIAL_DAYS > 0 arranca en prueba gratis
   * (entra al panel y conecta su WhatsApp); si no, queda en PENDING_PAYMENT hasta pagar.
   */
  async register(body: RegisterBody): Promise<string> {
    const plan = await this.prisma.plan.findFirst({ where: { slug: body.planSlug, isPublic: true } });
    if (!plan) throw new NotFoundException('Ese plan no existe');

    const exists = await this.prisma.user.findUnique({ where: { email: body.email }, select: { id: true } });
    if (exists) throw new ConflictException('Ya hay una cuenta con ese email. Iniciá sesión.');

    const trialDays = this.config.get('TRIAL_DAYS', { infer: true });
    const trial =
      trialDays > 0
        ? { status: 'TRIALING' as const, trialEndsAt: new Date(Date.now() + trialDays * 86_400_000) }
        : { status: 'PENDING_PAYMENT' as const };
    const user = await this.prisma.user.create({
      data: {
        email: body.email,
        name: body.name,
        passwordHash: await argon2.hash(body.password),
        role: 'CLIENT_OWNER',
        organization: { create: { name: body.businessName, country: body.country, planId: plan.id, ...trial } },
      },
    });
    // Prepara su bot en segundo plano (workflow en n8n y calendario).
    this.events.publish({ orgId: user.organizationId!, type: 'organization.created', data: {} });
    return this.jwt.signAsync({ sub: user.id });
  }

  /** Cambio de contraseña del propio usuario. Devuelve una sesión nueva: las demás quedan cerradas. */
  async changePassword(user: AuthUser, body: ChangePasswordBody): Promise<string> {
    const row = await this.prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
    const ok = row ? await argon2.verify(row.passwordHash, body.currentPassword).catch(() => false) : false;
    if (!ok) throw new BadRequestException('La contraseña actual no es correcta');

    await this.setPassword(user.id, body.newPassword);
    return this.jwt.signAsync({ sub: user.id });
  }

  /** Guarda la contraseña nueva y cierra todas las sesiones abiertas de ese usuario. */
  async setPassword(userId: string, password: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await argon2.hash(password), passwordChangedAt: new Date() },
    });
  }

  async me(user: AuthUser) {
    const organization = user.organizationId
      ? await this.prisma.organization.findUnique({
          where: { id: user.organizationId },
          select: {
            id: true,
            name: true,
            logoUrl: true,
            status: true,
            trialEndsAt: true,
            welcomeSeenAt: true,
            plan: { select: { slug: true, name: true, monthlyAmount: true, setupAmount: true, currency: true } },
          },
        })
      : null;
    return { id: user.id, email: user.email, name: user.name, role: user.role, organization };
  }
}
