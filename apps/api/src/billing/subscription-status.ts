import type Stripe from 'stripe';
import type { AccountStatus } from '../generated/prisma/enums.js';

/**
 * Estado de la cuenta según la suscripción de Stripe.
 * Una cuenta que suspendimos por pasar los días de gracia sigue suspendida mientras Stripe diga
 * past_due: solo un pago (estado active) la reactiva.
 */
export function accountStatusFor(stripeStatus: Stripe.Subscription.Status, current: AccountStatus): AccountStatus {
  switch (stripeStatus) {
    case 'active':
    case 'trialing':
      return 'ACTIVE';
    case 'past_due':
      return current === 'SUSPENDED' ? 'SUSPENDED' : 'PAST_DUE';
    case 'unpaid':
    case 'paused':
      return 'SUSPENDED';
    case 'canceled':
    case 'incomplete_expired':
      return 'CANCELED';
    case 'incomplete':
    default:
      // Un checkout que quedó a medias no le corta la prueba gratis.
      return current === 'ACTIVE' || current === 'TRIALING' ? current : 'PENDING_PAYMENT';
  }
}

/** En las versiones nuevas de la API el período vive en cada ítem de la suscripción. */
export function periodEnd(sub: Stripe.Subscription): Date {
  const ends = sub.items.data.map((i) => i.current_period_end);
  return new Date(Math.max(...ends, 0) * 1000);
}

export function subscriptionIdOf(invoice: Stripe.Invoice): string | null {
  const ref = invoice.parent?.subscription_details?.subscription;
  if (!ref) return null;
  return typeof ref === 'string' ? ref : ref.id;
}

/** Cuánto de la factura corresponde al alta (precio único) y cuánto al abono. */
export function splitInvoice(invoice: Stripe.Invoice, setupPriceId: string | null) {
  let setup = 0;
  for (const line of invoice.lines.data) {
    const price = line.pricing?.price_details?.price;
    const priceId = typeof price === 'string' ? price : price?.id;
    if (setupPriceId && priceId === setupPriceId) setup += line.amount;
  }
  const total = invoice.status === 'paid' ? invoice.amount_paid : invoice.amount_due;
  return { setup, subscription: Math.max(total - setup, 0), total };
}
