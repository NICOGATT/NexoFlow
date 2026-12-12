import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Role } from '../generated/prisma/enums.js';
import { IS_PUBLIC, ROLES } from './auth.decorators.js';
import { sessionRevoked } from './auth.session.js';
import { SESSION_COOKIE, type AuthUser } from './auth.types.js';

/**
 * Guard global: toda ruta pide sesión salvo @Public(). Lee el JWT de la cookie httpOnly
 * y vuelve a cargar usuario y organización desde la base, así un cambio de rol o una
 * suspensión rigen desde el próximo request.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token: string | undefined = req.cookies?.[SESSION_COOKIE];
    if (!token) throw new UnauthorizedException('Iniciá sesión');

    let payload: { sub: string; iat?: number };
    try {
      payload = await this.jwt.verifyAsync<{ sub: string; iat?: number }>(token);
    } catch {
      throw new UnauthorizedException('La sesión venció');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { organization: { select: { status: true, pastDueSince: true, trialEndsAt: true } } },
    });
    // Cambiar la contraseña cierra las sesiones abiertas en otros dispositivos.
    if (!user || sessionRevoked(payload.iat, user.passwordChangedAt)) throw new UnauthorizedException('La sesión venció');

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      organizationId: user.organizationId,
      organizationStatus: user.organization?.status ?? null,
      pastDueSince: user.organization?.pastDueSince ?? null,
      trialEndsAt: user.organization?.trialEndsAt ?? null,
    };

    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, targets);
    if (roles && !roles.includes(user.role)) throw new ForbiddenException('No tenés permiso para esto');
    return true;
  }
}
