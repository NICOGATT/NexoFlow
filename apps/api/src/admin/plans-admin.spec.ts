import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { changedPrices, PlansAdminService } from './plans-admin.service.js';

const plan = { id: 'p1', slug: 'pro', name: 'Pro', currency: 'usd', setupAmount: 49000, monthlyAmount: 14900, stripeSetupPriceId: 'price_setup_old', stripeMonthlyPriceId: 'price_month_old' };

function build(stripe: unknown, found: unknown = plan) {
  const prisma = { plan: { findUnique: vi.fn().mockResolvedValue(found), update: vi.fn().mockResolvedValue({ id: 'p1' }) } };
  return { prisma, svc: new PlansAdminService(prisma as never, stripe as never) };
}

const stripeMock = () => ({
  prices: {
    retrieve: vi.fn().mockResolvedValue({ product: 'prod_1', lookup_key: 'nexoflow_pro_monthly' }),
    create: vi.fn().mockResolvedValue({ id: 'price_new' }),
    update: vi.fn().mockResolvedValue({}),
  },
});

describe('changedPrices', () => {
  it('solo marca los montos que cambiaron', () => {
    expect(changedPrices(plan, { monthlyAmount: 19900 })).toEqual(['monthly']);
    expect(changedPrices(plan, { setupAmount: 49000, monthlyAmount: 14900 })).toEqual([]);
    expect(changedPrices(plan, { setupAmount: 0, monthlyAmount: 1 })).toEqual(['setup', 'monthly']);
  });
});

describe('PlansAdminService.update', () => {
  it('crea el precio nuevo, archiva el viejo y guarda el id nuevo', async () => {
    const stripe = stripeMock();
    const { svc, prisma } = build(stripe);
    const res = await svc.update('p1', { monthlyAmount: 19900 });
    expect(stripe.prices.create).toHaveBeenCalledWith(expect.objectContaining({ product: 'prod_1', unit_amount: 19900, recurring: { interval: 'month' }, lookup_key: 'nexoflow_pro_monthly', transfer_lookup_key: true }));
    expect(stripe.prices.update).toHaveBeenCalledWith('price_month_old', { active: false });
    expect(prisma.plan.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { monthlyAmount: 19900, stripeMonthlyPriceId: 'price_new' } });
    expect(res.repriced).toBe(true);
  });

  it('no toca Stripe si solo cambia un texto', async () => {
    const stripe = stripeMock();
    const { svc, prisma } = build(stripe);
    const res = await svc.update('p1', { tagline: 'Nuevo' });
    expect(stripe.prices.create).not.toHaveBeenCalled();
    expect(prisma.plan.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { tagline: 'Nuevo' } });
    expect(res.repriced).toBe(false);
  });

  it('sin Stripe (modo demo) guarda solo en la base', async () => {
    const { svc, prisma } = build(null);
    await svc.update('p1', { setupAmount: 100000 });
    expect(prisma.plan.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { setupAmount: 100000 } });
  });

  it('si Stripe falla no guarda nada', async () => {
    const stripe = stripeMock();
    stripe.prices.create.mockRejectedValue(new Error('boom'));
    const { svc, prisma } = build(stripe);
    await expect(svc.update('p1', { monthlyAmount: 19900 })).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(prisma.plan.update).not.toHaveBeenCalled();
  });

  it('plan inexistente', async () => {
    const { svc } = build(null, null);
    await expect(svc.update('nope', { name: 'X' })).rejects.toBeInstanceOf(NotFoundException);
  });
});
