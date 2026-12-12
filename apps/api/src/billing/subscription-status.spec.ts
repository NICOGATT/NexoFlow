import type Stripe from 'stripe';
import { hasPaidAccess } from '../auth/account-status.guard.js';
import type { AuthUser } from '../auth/auth.types.js';
import { pickNew } from '../automations/n8n-sync.service.js';
import type { N8nExecution } from '../automations/n8n.client.js';
import { accountStatusFor, splitInvoice } from './subscription-status.js';

describe('accountStatusFor', () => {
  it('activa con una suscripción al día', () => {
    expect(accountStatusFor('active', 'PENDING_PAYMENT')).toBe('ACTIVE');
    expect(accountStatusFor('active', 'SUSPENDED')).toBe('ACTIVE');
  });
  it('past_due no saca de la suspensión: solo un pago reactiva', () => {
    expect(accountStatusFor('past_due', 'ACTIVE')).toBe('PAST_DUE');
    expect(accountStatusFor('past_due', 'SUSPENDED')).toBe('SUSPENDED');
  });
  it('unpaid suspende y canceled cancela', () => {
    expect(accountStatusFor('unpaid', 'PAST_DUE')).toBe('SUSPENDED');
    expect(accountStatusFor('canceled', 'ACTIVE')).toBe('CANCELED');
  });
  it('incomplete no da acceso a una cuenta nueva', () => {
    expect(accountStatusFor('incomplete', 'PENDING_PAYMENT')).toBe('PENDING_PAYMENT');
  });
  it('un checkout a medias no corta la prueba gratis, y pagar la termina', () => {
    expect(accountStatusFor('incomplete', 'TRIALING')).toBe('TRIALING');
    expect(accountStatusFor('active', 'TRIALING')).toBe('ACTIVE');
  });
});

describe('splitInvoice', () => {
  const line = (price: string, amount: number) => ({ amount, pricing: { price_details: { price } } });
  it('separa el alta del abono en la primera factura', () => {
    const invoice = {
      status: 'paid',
      amount_paid: 63_900,
      amount_due: 63_900,
      lines: { data: [line('price_setup', 49_000), line('price_monthly', 14_900)] },
    } as unknown as Stripe.Invoice;
    expect(splitInvoice(invoice, 'price_setup')).toEqual({ setup: 49_000, subscription: 14_900, total: 63_900 });
  });
  it('una renovación no tiene alta', () => {
    const invoice = {
      status: 'paid',
      amount_paid: 14_900,
      amount_due: 14_900,
      lines: { data: [line('price_monthly', 14_900)] },
    } as unknown as Stripe.Invoice;
    expect(splitInvoice(invoice, 'price_setup')).toEqual({ setup: 0, subscription: 14_900, total: 14_900 });
  });
});

describe('hasPaidAccess', () => {
  const base: AuthUser = {
    id: 'u',
    email: 'a@b.c',
    name: 'A',
    role: 'CLIENT_OWNER',
    organizationId: 'o',
    organizationStatus: 'ACTIVE',
    pastDueSince: null,
    trialEndsAt: null,
  };
  const now = new Date('2026-11-28T12:00:00Z');
  it('sin pagar no entra', () => {
    expect(hasPaidAccess({ ...base, organizationStatus: 'PENDING_PAYMENT' }, 7, now)).toBe(false);
    expect(hasPaidAccess({ ...base, organizationStatus: 'SUSPENDED' }, 7, now)).toBe(false);
  });
  it('con pago vencido entra solo dentro de los días de gracia', () => {
    const since = (days: number) => new Date(now.getTime() - days * 86_400_000);
    expect(hasPaidAccess({ ...base, organizationStatus: 'PAST_DUE', pastDueSince: since(3) }, 7, now)).toBe(true);
    expect(hasPaidAccess({ ...base, organizationStatus: 'PAST_DUE', pastDueSince: since(8) }, 7, now)).toBe(false);
  });
  it('en prueba gratis entra hasta que vence', () => {
    const inDays = (days: number) => new Date(now.getTime() + days * 86_400_000);
    expect(hasPaidAccess({ ...base, organizationStatus: 'TRIALING', trialEndsAt: inDays(2) }, 7, now)).toBe(true);
    expect(hasPaidAccess({ ...base, organizationStatus: 'TRIALING', trialEndsAt: inDays(-1) }, 7, now)).toBe(false);
    expect(hasPaidAccess({ ...base, organizationStatus: 'TRIALING', trialEndsAt: null }, 7, now)).toBe(false);
  });
  it('el admin siempre entra', () => {
    expect(hasPaidAccess({ ...base, role: 'ADMIN', organizationStatus: null }, 7, now)).toBe(true);
  });
});

describe('pickNew (cursor de ejecuciones de n8n)', () => {
  const ex = (id: number, status: N8nExecution['status']): N8nExecution => ({
    id: String(id),
    workflowId: 'w',
    status,
    startedAt: '2026-11-28T10:00:00Z',
    stoppedAt: status === 'running' ? null : '2026-11-28T10:00:02Z',
  });
  it('toma solo las nuevas y terminadas', () => {
    const { done, nextCursor } = pickNew([ex(12, 'success'), ex(11, 'error'), ex(10, 'success')], '10');
    expect(done.map((e) => e.id)).toEqual(['11', '12']);
    expect(nextCursor).toBe('12');
  });
  it('no adelanta el cursor más allá de una ejecución que sigue corriendo', () => {
    const { done, nextCursor } = pickNew([ex(13, 'success'), ex(12, 'running'), ex(11, 'success')], '10');
    expect(done.map((e) => e.id)).toEqual(['11', '13']);
    expect(nextCursor).toBe('11');
  });
});
