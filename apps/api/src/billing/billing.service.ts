import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import Stripe from 'stripe';
import type { Env } from '../config/env.js';
import { EventsService, type PortalEvent } from '../events/events.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { AccountStatus, PaymentKind } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { STRIPE } from './stripe.provider.js';
import { accountStatusFor, periodEnd, splitInvoice, subscriptionIdOf } from './subscription-status.js';

type Tx = Prisma.TransactionClient;
type Effect = (tx: Tx) => Promise<PortalEvent[]>;

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === 'P2002';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    @Inject(STRIPE) private readonly stripe: Stripe | null,
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private requireStripe(): Stripe {
    if (!this.stripe) throw new ServiceUnavailableException('Los pagos todavía no están configurados');
    return this.stripe;
  }

  get stripeEnabled() {
    return this.stripe !== null;
  }

  // ───────────── Checkout: alta + primer mes en un solo cobro ─────────────

  async createCheckout(orgId: string, email: string): Promise<{ url: string }> {
    const stripe = this.requireStripe();
    const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId }, include: { plan: true } });

    if (org.status === 'ACTIVE' || org.status === 'PAST_DUE') throw new ConflictException('Tu plan ya está activo');
    if (org.status === 'SUSPENDED') throw new ConflictException('Regularizá el pago desde Facturación');
    // Con alta en 0 el plan es solo suscripción: no hace falta (ni se cobra) el precio único.
    const withSetup = org.plan.setupAmount > 0;
    if (!org.plan.stripeMonthlyPriceId || (withSetup && !org.plan.stripeSetupPriceId)) {
      throw new ServiceUnavailableException('Este plan todavía no tiene precios en Stripe');
    }

    let customer = org.stripeCustomerId;
    if (!customer) {
      const created = await stripe.customers.create(
        { email, name: org.name, metadata: { orgId: org.id } },
        { idempotencyKey: `customer-${org.id}` },
      );
      customer = created.id;
      await this.prisma.organization.update({ where: { id: org.id }, data: { stripeCustomerId: customer } });
    }

    const appUrl = this.config.get('APP_URL', { infer: true });
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer,
      client_reference_id: org.id,
      line_items: [
        { price: org.plan.stripeMonthlyPriceId, quantity: 1 }, // recurrente
        ...(withSetup ? [{ price: org.plan.stripeSetupPriceId!, quantity: 1 }] : []), // único: solo en la primera factura
      ],
      metadata: { orgId: org.id },
      subscription_data: { metadata: { orgId: org.id } },
      allow_promotion_codes: true,
      locale: 'es',
      success_url: `${appUrl}/bienvenida?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/plan`,
    });
    if (!session.url) throw new ServiceUnavailableException('Stripe no devolvió la página de pago');
    return { url: session.url };
  }

  async createPortal(orgId: string): Promise<{ url: string }> {
    const stripe = this.requireStripe();
    const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
    if (!org.stripeCustomerId) throw new NotFoundException('Todavía no hay datos de facturación');
    const session = await stripe.billingPortal.sessions.create({
      customer: org.stripeCustomerId,
      return_url: `${this.config.get('APP_URL', { infer: true })}/app/facturacion`,
    });
    return { url: session.url };
  }

  async listPayments(orgId: string) {
    const rows = await this.prisma.payment.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rows.map((p) => ({
      id: p.id,
      kind: p.kind,
      setupAmount: p.setupAmount,
      subscriptionAmount: p.subscriptionAmount,
      total: p.total,
      currency: p.currency,
      status: p.status,
      invoiceUrl: p.invoiceUrl,
      paidAt: p.paidAt,
      createdAt: p.createdAt,
    }));
  }

  // ───────────── Webhooks ─────────────

  /**
   * Procesa un evento ya verificado. Idempotente: el id del evento es la clave primaria de StripeEvent
   * y se inserta en la misma transacción que los cambios, así un reintento de Stripe no aplica dos veces.
   * Lo que viene de Stripe por red se lee antes de abrir la transacción, y siempre fresco (no del payload),
   * para que el orden de llegada de los eventos no importe.
   */
  async handleEvent(event: Stripe.Event): Promise<'processed' | 'duplicate' | 'ignored'> {
    if (await this.prisma.stripeEvent.findUnique({ where: { id: event.id }, select: { id: true } })) {
      return 'duplicate';
    }
    const effect = await this.prepare(event);
    let published: PortalEvent[] = [];
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.stripeEvent.create({ data: { id: event.id, type: event.type } });
        if (effect) published = await effect(tx);
      });
    } catch (e) {
      if (isUniqueViolation(e)) return 'duplicate';
      throw e;
    }
    published.forEach((e) => this.events.publish(e));
    return effect ? 'processed' : 'ignored';
  }

  private async prepare(event: Stripe.Event): Promise<Effect | null> {
    const stripe = this.requireStripe();
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        if (session.mode !== 'subscription' || !session.subscription) return null;
        const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription.id;
        const sub = await stripe.subscriptions.retrieve(subId);
        return (tx) => this.syncSubscription(tx, sub);
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const sub = await stripe.subscriptions.retrieve(event.data.object.id);
        return (tx) => this.syncSubscription(tx, sub);
      }
      case 'invoice.paid':
      case 'invoice.payment_failed': {
        const invoice = await stripe.invoices.retrieve(event.data.object.id!);
        const subId = subscriptionIdOf(invoice);
        const sub = subId ? await stripe.subscriptions.retrieve(subId) : null;
        return async (tx) => {
          const out = await this.recordInvoice(tx, invoice, sub);
          if (sub) out.push(...(await this.syncSubscription(tx, sub)));
          return out;
        };
      }
      default:
        return null;
    }
  }

  private async orgIdFor(tx: Tx, metadataOrgId: string | undefined, customer: string | Stripe.Customer | Stripe.DeletedCustomer | null) {
    if (metadataOrgId) return metadataOrgId;
    const customerId = typeof customer === 'string' ? customer : customer?.id;
    if (!customerId) return null;
    const org = await tx.organization.findUnique({ where: { stripeCustomerId: customerId }, select: { id: true } });
    return org?.id ?? null;
  }

  private async syncSubscription(tx: Tx, sub: Stripe.Subscription): Promise<PortalEvent[]> {
    const orgId = await this.orgIdFor(tx, sub.metadata?.orgId, sub.customer);
    if (!orgId) {
      this.logger.warn(`Suscripción ${sub.id} sin organización asociada`);
      return [];
    }
    const org = await tx.organization.findUnique({ where: { id: orgId } });
    if (!org) return [];

    const data = {
      stripeStatus: sub.status,
      currentPeriodEnd: periodEnd(sub),
      cancelAtPeriodEnd: sub.cancel_at_period_end,
    };
    await tx.subscription.upsert({
      where: { organizationId: orgId },
      create: { organizationId: orgId, stripeSubscriptionId: sub.id, ...data },
      update: { stripeSubscriptionId: sub.id, ...data },
    });

    const next = accountStatusFor(sub.status, org.status);
    return this.changeStatus(tx, org.id, org.status, next);
  }

  private async changeStatus(tx: Tx, orgId: string, prev: AccountStatus, next: AccountStatus): Promise<PortalEvent[]> {
    if (prev === next) return [];
    await tx.organization.update({
      where: { id: orgId },
      data: {
        status: next,
        pastDueSince: next === 'PAST_DUE' ? new Date() : next === 'SUSPENDED' ? undefined : null,
        canceledAt: next === 'CANCELED' ? new Date() : null,
      },
    });
    const out: PortalEvent[] = [{ orgId, type: 'account.status_changed', data: { from: prev, to: next } }];
    if (next === 'ACTIVE' && (prev === 'PENDING_PAYMENT' || prev === 'TRIALING')) out.push({ orgId, type: 'account.activated', data: {} });
    return out;
  }

  private async recordInvoice(tx: Tx, invoice: Stripe.Invoice, sub: Stripe.Subscription | null): Promise<PortalEvent[]> {
    const orgId = await this.orgIdFor(tx, sub?.metadata?.orgId, invoice.customer);
    if (!orgId || !invoice.id) return [];
    const org = await tx.organization.findUnique({ where: { id: orgId }, include: { plan: true } });
    if (!org) return [];

    const paid = invoice.status === 'paid';
    const split = splitInvoice(invoice, org.plan.stripeSetupPriceId);
    const kind: PaymentKind =
      invoice.billing_reason === 'subscription_create'
        ? 'SETUP_PLUS_FIRST_MONTH'
        : invoice.billing_reason === 'subscription_cycle'
          ? 'MONTHLY'
          : 'ADJUSTMENT';
    const paidAt = invoice.status_transitions?.paid_at ? new Date(invoice.status_transitions.paid_at * 1000) : null;

    const data = {
      kind,
      setupAmount: split.setup,
      subscriptionAmount: split.subscription,
      total: split.total,
      currency: invoice.currency,
      status: paid ? ('PAID' as const) : ('FAILED' as const),
      invoiceUrl: invoice.hosted_invoice_url ?? null,
      paidAt,
    };
    await tx.payment.upsert({
      where: { stripeInvoiceId: invoice.id },
      create: { organizationId: orgId, stripeInvoiceId: invoice.id, ...data },
      update: data,
    });
    return [
      {
        orgId,
        type: paid ? 'payment.succeeded' : 'payment.failed',
        data: { total: split.total, currency: invoice.currency, kind },
      },
    ];
  }

  // ───────────── Días de gracia ─────────────

  /** Cada hora: las cuentas con pago vencido hace más de GRACE_DAYS pasan a SUSPENDED. */
  @Interval('grace-period', 60 * 60 * 1000)
  async suspendOverdue() {
    const graceDays = this.config.get('GRACE_DAYS', { infer: true });
    const limit = new Date(Date.now() - graceDays * 86_400_000);
    const overdue = await this.prisma.organization.findMany({
      where: { status: 'PAST_DUE', pastDueSince: { lt: limit } },
      select: { id: true },
    });
    for (const { id } of overdue) {
      const events = await this.prisma.$transaction((tx) => this.changeStatus(tx, id, 'PAST_DUE', 'SUSPENDED'));
      events.forEach((e) => this.events.publish(e));
      this.logger.log(`Organización ${id} suspendida por falta de pago`);
    }
  }

  /** Cada hora: las pruebas gratis vencidas pasan a PENDING_PAYMENT (el acceso ya se corta al vencer). */
  @Interval('trial-end', 60 * 60 * 1000)
  async endExpiredTrials() {
    const expired = await this.prisma.organization.findMany({
      where: { status: 'TRIALING', trialEndsAt: { lt: new Date() } },
      select: { id: true },
    });
    for (const { id } of expired) {
      const events = await this.prisma.$transaction((tx) => this.changeStatus(tx, id, 'TRIALING', 'PENDING_PAYMENT'));
      events.forEach((e) => this.events.publish(e));
      this.logger.log(`Organización ${id}: terminó la prueba gratis`);
    }
  }

  // ───────────── Modo demo (solo desarrollo, sin Stripe) ─────────────

  /** Simula un pago aprobado para recorrer el flujo completo sin claves de Stripe. */
  async simulatePayment(orgId: string) {
    const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId }, include: { plan: true } });
    if (org.status === 'ACTIVE') throw new ConflictException('Tu plan ya está activo');
    const events = await this.prisma.$transaction(async (tx) => {
      await tx.payment.create({
        data: {
          organizationId: org.id,
          stripeInvoiceId: `demo_${org.id}_${Date.now()}`,
          kind: 'SETUP_PLUS_FIRST_MONTH',
          setupAmount: org.plan.setupAmount,
          subscriptionAmount: org.plan.monthlyAmount,
          total: org.plan.setupAmount + org.plan.monthlyAmount,
          currency: org.plan.currency,
          status: 'PAID',
          paidAt: new Date(),
        },
      });
      return this.changeStatus(tx, org.id, org.status, 'ACTIVE');
    });
    // Un poco de suspenso para que la pantalla de bienvenida tenga su momento.
    setTimeout(() => events.forEach((e) => this.events.publish(e)), 1200);
    return { ok: true };
  }
}
