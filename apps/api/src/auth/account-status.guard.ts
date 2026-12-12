import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Env } from '../config/env.js';
import { PaymentRequiredException } from '../common/payment-required.exception.js';
import { REQUIRES_ACTIVE } from './auth.decorators.js';
import type { AuthUser } from './auth.types.js';

/** Reglas de acceso por estado de cuenta. La prueba gratis da acceso hasta que vence. */
export function hasPaidAccess(user: AuthUser, graceDays: number, now = new Date()): boolean {
  if (user.role === 'ADMIN') return true;
  switch (user.organizationStatus) {
    case 'ACTIVE':
      return true;
    case 'TRIALING':
      return !!user.trialEndsAt && now < user.trialEndsAt;
    case 'PAST_DUE':
      if (!user.pastDueSince) return true;
      return now.getTime() - user.pastDueSince.getTime() < graceDays * 86_400_000;
    default:
      return false;
  }
}

/** Corre después de AuthGuard. Solo actúa en rutas con @RequiresActiveAccount(). */
@Injectable()
export class AccountStatusGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService<Env, true>,
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<boolean>(REQUIRES_ACTIVE, [ctx.getHandler(), ctx.getClass()]);
    if (!required) return true;
    const user: AuthUser | undefined = ctx.switchToHttp().getRequest().user;
    if (!user) return true;
    if (hasPaidAccess(user, this.config.get('GRACE_DAYS', { infer: true }))) return true;
    throw new PaymentRequiredException(user.organizationStatus ?? 'PENDING_PAYMENT');
  }
}
