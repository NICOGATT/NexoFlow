import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '../auth/auth.service.js';
import { daysAgo, localDay } from '../common/dates.js';
import type { Env } from '../config/env.js';
import { EventsService } from '../events/events.service.js';
import { N8nClient } from '../automations/n8n.client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { LinkAutomation, UpdateAutomation, UpdateOrg } from './admin.schemas.js';
import { buildWorkflowRows } from './workflows.js';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly n8n: N8nClient,
    private readonly events: EventsService,
    private readonly config: ConfigService<Env, true>,
    private readonly auth: AuthService,
  ) {}

  /** MRR, cuentas por estado, cobros recientes y automatizaciones con errores hoy. */
  async overview() {
    const today = localDay(new Date(), this.config.get('TIMEZONE', { infer: true }));
    const [orgs, payments, failing, openTickets] = await Promise.all([
      this.prisma.organization.findMany({ select: { status: true, plan: { select: { monthlyAmount: true } } } }),
      this.prisma.payment.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: { organization: { select: { id: true, name: true } } },
      }),
      this.prisma.dailyMetric.findMany({
        where: { date: today, errors: { gt: 0 } },
        include: { automation: { select: { id: true, name: true, organization: { select: { id: true, name: true } } } } },
        orderBy: { errors: 'desc' },
        take: 10,
      }),
      this.prisma.ticket.count({ where: { status: 'OPEN' } }),
    ]);
    const byStatus: Record<string, number> = {};
    let mrr = 0;
    for (const o of orgs) {
      byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
      if (o.status === 'ACTIVE' || o.status === 'PAST_DUE') mrr += o.plan.monthlyAmount;
    }
    const collected30d = await this.prisma.payment.aggregate({
      where: { status: 'PAID', paidAt: { gte: daysAgo(today, 30) } },
      _sum: { total: true },
    });
    return {
      mrr,
      collected30d: collected30d._sum.total ?? 0,
      byStatus,
      openTickets,
      recentPayments: payments.map((p) => ({
        id: p.id,
        organization: p.organization,
        kind: p.kind,
        total: p.total,
        currency: p.currency,
        status: p.status,
        at: p.paidAt ?? p.createdAt,
      })),
      failingToday: failing.map((m) => ({
        automationId: m.automation.id,
        automationName: m.automation.name,
        organization: m.automation.organization,
        errors: m.errors,
        runs: m.runs,
      })),
    };
  }

  async organizations() {
    const orgs = await this.prisma.organization.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        plan: { select: { name: true, monthlyAmount: true, currency: true } },
        subscription: { select: { currentPeriodEnd: true, stripeStatus: true } },
        _count: { select: { automations: true, users: true } },
      },
    });
    return orgs.map((o) => ({
      id: o.id,
      name: o.name,
      country: o.country,
      status: o.status,
      plan: o.plan,
      nextChargeAt: o.subscription?.currentPeriodEnd ?? null,
      automations: o._count.automations,
      users: o._count.users,
      createdAt: o.createdAt,
    }));
  }

  async organization(id: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        plan: true,
        subscription: true,
        users: { select: { id: true, name: true, email: true, role: true, lastLoginAt: true } },
        automations: { orderBy: { createdAt: 'asc' } },
        payments: { orderBy: { createdAt: 'desc' }, take: 24 },
      },
    });
    if (!org) throw new NotFoundException('No existe esa organización');
    const { plan, ...rest } = org;
    return {
      ...rest,
      plan: { id: plan.id, name: plan.name, setupAmount: plan.setupAmount, monthlyAmount: plan.monthlyAmount, currency: plan.currency, automationLimit: plan.automationLimit },
    };
  }

  async updateOrganization(id: string, body: UpdateOrg) {
    await this.prisma.organization.update({ where: { id }, data: body });
    return this.organization(id);
  }

  async linkAutomation(orgId: string, body: LinkAutomation) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      include: { plan: true, _count: { select: { automations: true } } },
    });
    if (!org) throw new NotFoundException('No existe esa organización');
    if (org._count.automations >= org.plan.automationLimit) {
      throw new ConflictException(`El plan ${org.plan.name} permite ${org.plan.automationLimit} automatizaciones`);
    }
    const taken = await this.prisma.automation.findUnique({ where: { n8nWorkflowId: body.n8nWorkflowId } });
    if (taken) throw new ConflictException('Ese workflow ya está vinculado a otra automatización');

    const automation = await this.prisma.automation.create({
      data: { organizationId: orgId, ...body, status: 'BUILDING' },
    });
    this.events.publish({ orgId, type: 'automation.updated', data: { automationId: automation.id, status: automation.status } });
    return automation;
  }

  async updateAutomation(id: string, body: UpdateAutomation) {
    const current = await this.prisma.automation.findUnique({ where: { id }, include: { organization: true } });
    if (!current) throw new NotFoundException('No existe esa automatización');
    if (body.status === 'ACTIVE' && !['ACTIVE', 'PAST_DUE'].includes(current.organization.status)) {
      throw new ConflictException('La cuenta no tiene el pago al día');
    }
    // Aunque el portal ya tenga ese estado, se lo manda a n8n: si alguien lo cambió directo en n8n, así se vuelven a poner de acuerdo.
    if (body.status && this.n8n.enabled && !current.n8nWorkflowId.startsWith('demo-')) {
      await this.n8n.setActive(current.n8nWorkflowId, body.status === 'ACTIVE');
    }
    const updated = await this.prisma.automation.update({ where: { id }, data: body });
    this.events.publish({
      orgId: current.organizationId,
      type: 'automation.updated',
      data: { automationId: id, status: updated.status },
    });
    return updated;
  }

  async resetPassword(userId: string, password: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (!user) throw new NotFoundException('No existe ese usuario');
    // La del admin se cambia desde "Mi cuenta", pidiendo la actual.
    if (user.role === 'ADMIN') throw new ForbiddenException('Tu contraseña cambiala desde Mi cuenta');
    await this.auth.setPassword(userId, password);
  }

  /** Todos los workflows de n8n con su cliente (si tiene), si están prendidos y su última ejecución. */
  async n8nWorkflows() {
    const editorUrl = this.config.get('N8N_URL', { infer: true }).replace(/\/+$/, '');
    if (!this.n8n.enabled) return { enabled: false, editorUrl, workflows: [] };
    const [workflows, automations, executions] = await Promise.all([
      this.n8n.listWorkflows(),
      this.prisma.automation.findMany({
        select: { id: true, name: true, status: true, n8nWorkflowId: true, organization: { select: { id: true, name: true, status: true } } },
      }),
      // Sin ejecuciones la lista sirve igual: solo falta la columna de "última ejecución".
      this.n8n.latestExecutions().catch(() => []),
    ]);
    const templateId = this.config.get('N8N_BOT_TEMPLATE_ID', { infer: true });
    return { enabled: true, editorUrl, workflows: buildWorkflowRows(workflows, automations, executions, templateId) };
  }

  /**
   * Prende o apaga en n8n un workflow que no es de ningún cliente.
   * Los de clientes pasan por updateAutomation (respeta el pago y avisa al panel del cliente);
   * la plantilla no se prende nunca: recibiría mensajes como si fuera un bot real.
   */
  async setWorkflowActive(workflowId: string, active: boolean) {
    if (workflowId === this.config.get('N8N_BOT_TEMPLATE_ID', { infer: true })) {
      throw new ConflictException('La plantilla del bot no se activa: se copia para cada cliente');
    }
    const automation = await this.prisma.automation.findUnique({ where: { n8nWorkflowId: workflowId }, select: { id: true } });
    if (automation) throw new ConflictException('Ese workflow es de un cliente: activalo desde su automatización');
    await this.n8n.setActive(workflowId, active);
    return { id: workflowId, active };
  }
}
