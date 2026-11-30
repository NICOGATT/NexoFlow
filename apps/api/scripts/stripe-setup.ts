/**
 * Crea en Stripe (modo test) un producto por plan con sus dos precios: el alta (único) y el abono
 * (mensual), y guarda los ids en la base. Usa lookup_keys, así que correrlo de nuevo no duplica.
 *   npm run stripe:setup
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import Stripe from 'stripe';
import { PrismaClient } from '../src/generated/prisma/client.js';

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error('Falta STRIPE_SECRET_KEY en apps/api/.env');
  process.exit(1);
}
if (!key.startsWith('sk_test_') && !key.startsWith('rk_test_')) {
  console.error('Por seguridad este script solo corre con claves de test (sk_test_…).');
  process.exit(1);
}

const stripe = new Stripe(key);
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function priceFor(lookupKey: string, create: () => Promise<Stripe.Price>) {
  const found = await stripe.prices.list({ lookup_keys: [lookupKey], limit: 1 });
  return found.data[0] ?? create();
}

async function main() {
  const plans = await prisma.plan.findMany({ orderBy: { sortOrder: 'asc' } });
  for (const plan of plans) {
    const product =
      (await stripe.products.search({ query: `metadata['planSlug']:'${plan.slug}'` })).data[0] ??
      (await stripe.products.create({ name: `NexoFlow ${plan.name}`, metadata: { planSlug: plan.slug } }));

    const setup = await priceFor(`nexoflow_${plan.slug}_setup`, () =>
      stripe.prices.create({
        product: product.id,
        currency: plan.currency,
        unit_amount: plan.setupAmount,
        lookup_key: `nexoflow_${plan.slug}_setup`,
        nickname: `${plan.name}: alta`,
      }),
    );
    const monthly = await priceFor(`nexoflow_${plan.slug}_monthly`, () =>
      stripe.prices.create({
        product: product.id,
        currency: plan.currency,
        unit_amount: plan.monthlyAmount,
        recurring: { interval: 'month' },
        lookup_key: `nexoflow_${plan.slug}_monthly`,
        nickname: `${plan.name}: abono mensual`,
      }),
    );

    await prisma.plan.update({
      where: { id: plan.id },
      data: { stripeSetupPriceId: setup.id, stripeMonthlyPriceId: monthly.id },
    });
    console.log(`✓ ${plan.name}: alta ${setup.id} · mensual ${monthly.id}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
