import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Role } from '../generated/prisma/enums.js';
import type { AuthUser } from './auth.types.js';

export const IS_PUBLIC = 'nf:isPublic';
export const ROLES = 'nf:roles';
export const REQUIRES_ACTIVE = 'nf:requiresActive';

/** Ruta abierta, sin sesión. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Solo estos roles. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

/** Solo si la organización pagó (ACTIVE, o PAST_DUE dentro de los días de gracia). Si no, 402. */
export const RequiresActiveAccount = () => SetMetadata(REQUIRES_ACTIVE, true);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});
