import type { AccountStatus, Role } from '../generated/prisma/enums.js';

/** Lo que los guards dejan en `request.user`. Se arma desde la base en cada request, no desde el token. */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  organizationId: string | null;
  organizationStatus: AccountStatus | null;
  pastDueSince: Date | null;
  trialEndsAt: Date | null;
}

export const SESSION_COOKIE = 'nf_session';
export const SESSION_DAYS = 7;
