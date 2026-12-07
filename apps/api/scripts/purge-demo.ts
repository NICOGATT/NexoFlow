/**
 * Borra de la base el cliente demo que crea la semilla con SEED_DEMO=true (cobros, métricas y ejecuciones inventadas),
 * para que el admin muestre solo datos reales.
 *
 *   npm run db:purge-demo              # solo muestra qué borraría
 *   npm run db:purge-demo -- --confirm # lo borra (no se puede deshacer)
 *
 * Solo toca organizaciones que son demo de punta a punta: suscripción demo_sub_…, y todas sus automatizaciones
 * demo-… y todos sus cobros demo_in_…. Si una tiene algo real, la deja y avisa.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const confirm = process.argv.includes('--confirm');

async function main() {
  const candidates = await prisma.organization.findMany({
    where: { subscription: { stripeSubscriptionId: { startsWith: 'demo_sub_' } } },
    include: {
      automations: { select: { id: true, n8nWorkflowId: true, _count: { select: { metrics: true, runs: true } } } },
      payments: { select: { stripeInvoiceId: true } },
      users: { select: { email: true, role: true } },
      _count: { select: { tickets: true } },
    },
  });

  const demos = candidates.filter((o) => {
    const fake = o.automations.every((a) => a.n8nWorkflowId.startsWith('demo-')) && o.payments.every((p) => p.stripeInvoiceId.startsWith('demo_in_'));
    if (!fake) console.log(`· ${o.name}: tiene automatizaciones o cobros reales, no la toco`);
    return fake && o.users.every((u) => u.role !== 'ADMIN');
  });

  if (!demos.length) {
    console.log('No hay clientes demo para borrar.');
    return;
  }

  for (const o of demos) {
    const metrics = o.automations.reduce((n, a) => n + a._count.metrics, 0);
    const runs = o.automations.reduce((n, a) => n + a._count.runs, 0);
    console.log(
      `${confirm ? 'Borrando' : 'Borraría'} "${o.name}": ${o.users.length} usuario(s), ${o.automations.length} automatizaciones, ` +
        `${metrics} días de métricas, ${runs} ejecuciones, ${o.payments.length} cobros, ${o._count.tickets} tickets`,
    );
  }
  if (!confirm) {
    console.log('\nNo borré nada. Para borrarlo: npm run db:purge-demo -- --confirm');
    return;
  }

  const ids = demos.map((o) => o.id);
  await prisma.$transaction([
    // Métricas, ejecuciones y mensajes de tickets se van en cascada.
    prisma.ticket.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.automation.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.payment.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.subscription.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.user.deleteMany({ where: { organizationId: { in: ids } } }),
    prisma.organization.deleteMany({ where: { id: { in: ids } } }),
  ]);
  console.log(`✓ ${demos.length} cliente(s) demo borrado(s)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
