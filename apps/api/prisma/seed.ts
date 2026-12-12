/**
 * Datos iniciales: planes y el usuario admin. Se puede correr varias veces: no duplica nada.
 *   npm run db:seed
 * El cliente demo (con 30 días de métricas y cobros inventados) solo se crea con SEED_DEMO=true:
 * nunca en la base de producción, para que el panel muestre solo clientes y cobros reales.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import * as argon2 from 'argon2';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { localDay, daysAgo } from '../src/common/dates.js';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const TZ = process.env.TIMEZONE ?? 'America/Argentina/Buenos_Aires';

const plans = [
  {
    slug: 'esencial',
    name: 'Esencial',
    tagline: 'Una automatización que trabaja por vos todo el día',
    setupAmount: 49000,
    monthlyAmount: 14900,
    automationLimit: 1,
    sortOrder: 1,
    features: ['1 automatización a medida', 'Panel con resultados en vivo', 'Soporte por ticket', 'Ajustes menores incluidos'],
  },
  {
    slug: 'crecimiento',
    name: 'Crecimiento',
    tagline: 'Para negocios que ya no dan abasto con los mensajes',
    setupAmount: 89000,
    monthlyAmount: 29900,
    automationLimit: 3,
    sortOrder: 2,
    features: ['Hasta 3 automatizaciones', 'Agente de IA por WhatsApp', 'Resumen mensual compartible', 'Soporte prioritario'],
  },
  {
    slug: 'escala',
    name: 'Escala',
    tagline: 'Tu operación entera conectada',
    setupAmount: 149000,
    monthlyAmount: 54900,
    automationLimit: 8,
    sortOrder: 3,
    features: ['Hasta 8 automatizaciones', 'Integraciones con tu CRM', 'Reunión mensual de mejoras', 'Soporte en el día'],
  },
];

const demoAutomations = [
  { key: 'demo-turnos-whatsapp', name: 'Turnos por WhatsApp', description: 'Responde, ofrece horarios y agenda en Google Calendar.', minutes: 6, outcome: 'turnos agendados', perDay: [14, 30] },
  { key: 'demo-recordatorios', name: 'Recordatorios 24 h', description: 'Avisa el día anterior y confirma asistencia.', minutes: 2, outcome: 'recordatorios enviados', perDay: [10, 22] },
  { key: 'demo-resenas', name: 'Pedido de reseñas', description: 'Después de cada visita pide una reseña en Google.', minutes: 3, outcome: 'reseñas pedidas', perDay: [4, 12] },
];

const rand = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));

async function main() {
  for (const p of plans) {
    await prisma.plan.upsert({ where: { slug: p.slug }, create: p, update: { ...p } });
  }
  console.log(`✓ ${plans.length} planes`);

  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    await prisma.user.upsert({
      where: { email: adminEmail },
      create: { email: adminEmail, name: 'Equipo NexoFlow', role: 'ADMIN', passwordHash: await argon2.hash(adminPassword) },
      update: {},
    });
    console.log(`✓ admin ${adminEmail}`);
  }

  if (process.env.SEED_DEMO !== 'true') {
    console.log('· cliente demo: no se crea (SEED_DEMO=true para crearlo)');
    return;
  }
  const demoEmail = process.env.SEED_DEMO_EMAIL ?? 'demo@nexoflow.local';
  const demoPassword = process.env.SEED_DEMO_PASSWORD;
  if (!demoPassword || (await prisma.user.findUnique({ where: { email: demoEmail } }))) {
    console.log('· cliente demo: ya existe o falta SEED_DEMO_PASSWORD');
    return;
  }

  const plan = await prisma.plan.findUniqueOrThrow({ where: { slug: 'crecimiento' } });
  const today = localDay(new Date(), TZ);
  const org = await prisma.organization.create({
    data: {
      name: 'Estética Aurora',
      country: 'AR',
      status: 'ACTIVE',
      planId: plan.id,
      welcomeSeenAt: null,
      users: {
        create: { email: demoEmail, name: 'Equipo Aurora', role: 'CLIENT_OWNER', passwordHash: await argon2.hash(demoPassword) },
      },
      subscription: {
        create: {
          stripeSubscriptionId: `demo_sub_${Date.now()}`,
          stripeStatus: 'active',
          currentPeriodEnd: new Date(Date.now() + 18 * 86_400_000),
        },
      },
    },
  });

  // Cobros: alta + primer mes hace 72 días, y dos abonos mensuales.
  const charges = [
    { kind: 'SETUP_PLUS_FIRST_MONTH' as const, setup: plan.setupAmount, at: 72 },
    { kind: 'MONTHLY' as const, setup: 0, at: 42 },
    { kind: 'MONTHLY' as const, setup: 0, at: 12 },
  ];
  for (const [i, c] of charges.entries()) {
    await prisma.payment.create({
      data: {
        organizationId: org.id,
        stripeInvoiceId: `demo_in_${org.id}_${i}`,
        kind: c.kind,
        setupAmount: c.setup,
        subscriptionAmount: plan.monthlyAmount,
        total: c.setup + plan.monthlyAmount,
        currency: plan.currency,
        status: 'PAID',
        paidAt: new Date(Date.now() - c.at * 86_400_000),
      },
    });
  }

  for (const d of demoAutomations) {
    const automation = await prisma.automation.create({
      data: {
        organizationId: org.id,
        name: d.name,
        description: d.description,
        n8nWorkflowId: d.key,
        status: 'ACTIVE',
        minutesSavedPerRun: d.minutes,
        outcomeLabel: d.outcome,
        lastRunAt: new Date(),
      },
    });
    const metrics = [];
    for (let i = 29; i >= 1; i--) {
      // Crece un poco con el tiempo: el cliente ve la curva subir.
      const growth = 0.7 + (0.3 * (29 - i)) / 29;
      const runs = Math.round(rand(d.perDay[0], d.perDay[1]) * growth);
      const errors = Math.random() < 0.25 ? rand(0, 1) : 0;
      metrics.push({
        automationId: automation.id,
        date: daysAgo(today, i),
        runs,
        successes: runs - errors,
        errors,
        totalDurationMs: runs * rand(900, 2600),
      });
    }
    await prisma.dailyMetric.createMany({ data: metrics });

    const runs = [];
    for (let j = 0; j < 8; j++) {
      runs.push({
        id: `${d.key}:seed-${j}`,
        automationId: automation.id,
        status: 'SUCCESS' as const,
        startedAt: new Date(Date.now() - (j + 1) * rand(9, 40) * 60_000),
        durationMs: rand(800, 3000),
      });
    }
    await prisma.automationRun.createMany({ data: runs });
  }
  console.log(`✓ cliente demo ${demoEmail} con ${demoAutomations.length} automatizaciones`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
