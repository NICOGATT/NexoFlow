import { Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import Stripe from 'stripe';
import { STRIPE } from '../billing/stripe.provider.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpdatePlan } from './admin.schemas.js';

type PriceKind = 'setup' | 'monthly';

/** Qué precios de Stripe hay que rehacer: solo los que cambiaron de monto. */
export function changedPrices(
  plan: { setupAmount: number; monthlyAmount: number },
  body: Pick<UpdatePlan, 'setupAmount' | 'monthlyAmount'>,
): PriceKind[] {
  const out: PriceKind[] = [];
  if (body.setupAmount !== undefined && body.setupAmount !== plan.setupAmount) out.push('setup');
  if (body.monthlyAmount !== undefined && body.monthlyAmount !== plan.monthlyAmount) out.push('monthly');
  return out;
}

@Injectable()
export class PlansAdminService {
  private readonly logger = new Logger(PlansAdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STRIPE) private readonly stripe: Stripe | null,
  ) {}

  /** Todos los planes, también los que no son públicos, con cuántos clientes tiene cada uno. */
  async list() {
    const plans = await this.prisma.plan.findMany({
      orderBy: { sortOrder: 'asc' },
      include: { _count: { select: { organizations: true } } },
    });
    return {
      stripe: this.stripe !== null,
      plans: plans.map(({ stripeSetupPriceId, stripeMonthlyPriceId, _count, ...p }) => ({
        ...p,
        customers: _count.organizations,
        stripeLinked: !!stripeSetupPriceId && !!stripeMonthlyPriceId,
      })),
    };
  }

  /**
   * Los precios de Stripe no se editan: si cambia un monto se crea un precio nuevo (que hereda la lookup_key),
   * se archiva el viejo y el plan pasa a apuntar al nuevo. Quien ya está suscripto sigue pagando su precio
   * anterior hasta que se lo cambies en Stripe; el cambio rige para los altas nuevas.
   */
  async update(id: string, body: UpdatePlan) {
    const plan = await this.prisma.plan.findUnique({ where: { id } });
    if (!plan) throw new NotFoundException('No existe ese plan');

    const data: Record<string, unknown> = { ...body };
    const changed = changedPrices(plan, body);
    let repriced = false;

    if (changed.length && this.stripe && plan.stripeSetupPriceId && plan.stripeMonthlyPriceId) {
      for (const kind of changed) {
        const oldId = kind === 'setup' ? plan.stripeSetupPriceId : plan.stripeMonthlyPriceId;
        const amount = (kind === 'setup' ? body.setupAmount : body.monthlyAmount)!;
        data[kind === 'setup' ? 'stripeSetupPriceId' : 'stripeMonthlyPriceId'] = await this.replacePrice(oldId, kind, amount, plan.currency, body.name ?? plan.name);
      }
      repriced = true;
    }

    const updated = await this.prisma.plan.update({ where: { id }, data });
    this.logger.log(`Plan ${plan.slug} actualizado${repriced ? ' (precios nuevos en Stripe)' : ''}`);
    return { id: updated.id, repriced };
  }

  private async replacePrice(oldId: string, kind: PriceKind, amount: number, currency: string, planName: string): Promise<string> {
    const stripe = this.stripe!;
    try {
      const old = await stripe.prices.retrieve(oldId);
      const created = await stripe.prices.create({
        product: typeof old.product === 'string' ? old.product : old.product.id,
        currency,
        unit_amount: amount,
        ...(kind === 'monthly' ? { recurring: { interval: 'month' as const } } : {}),
        ...(old.lookup_key ? { lookup_key: old.lookup_key, transfer_lookup_key: true } : {}),
        nickname: `${planName}: ${kind === 'setup' ? 'alta' : 'abono mensual'}`,
      });
      // Archivado, el precio viejo sigue sirviendo a las suscripciones que ya lo usan.
      await stripe.prices.update(oldId, { active: false });
      return created.id;
    } catch (err) {
      this.logger.error(`Stripe: no pude cambiar el precio ${oldId}: ${(err as Error).message}`);
      throw new ServiceUnavailableException('Stripe no dejó cambiar el precio; no se guardó nada');
    }
  }
}
