import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { filter, Subscription } from 'rxjs';
import { N8nClient, type N8nWorkflow } from '../automations/n8n.client.js';
import type { Env } from '../config/env.js';
import { EventsService } from '../events/events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const BOT_AUTOMATION = {
  name: 'Turnos por WhatsApp',
  description: 'Responde, ofrece horarios y agenda los turnos en tu calendario.',
  minutesSavedPerRun: 6,
  outcomeLabel: 'mensajes respondidos',
};

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export function tokenMatches(token: string | undefined, hash: string | null): boolean {
  if (!token || !hash) return false;
  const a = Buffer.from(hashToken(token), 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Copia de la plantilla para un negocio: reemplaza los __MARCADORES__ (con el valor escapado para JSON)
 * y le da ids nuevos a los webhooks, así ninguno choca con los de la plantilla.
 * En la plantilla, los marcadores van solo en valores de texto planos (las asignaciones del nodo
 * "Configuración" y el path de los webhooks): adentro de un JSON o de código metido en un string
 * harían falta dos escapes. El resto de los nodos los leen de "Configuración".
 */
export function fillTemplate(template: Pick<N8nWorkflow, 'nodes' | 'connections'>, values: Record<string, string>) {
  let json = JSON.stringify({ nodes: template.nodes, connections: template.connections });
  for (const [key, value] of Object.entries(values)) {
    json = json.split(`__${key}__`).join(JSON.stringify(value).slice(1, -1));
  }
  const leftover = /__[A-Z_]+__/.exec(json);
  if (leftover) throw new Error(`La plantilla tiene un marcador sin completar: ${leftover[0]}`);
  const filled = JSON.parse(json) as Pick<N8nWorkflow, 'nodes' | 'connections'>;
  for (const node of filled.nodes) {
    if (node.type === 'n8n-nodes-base.webhook') node.webhookId = randomUUID();
    delete node.id;
  }
  return filled;
}

/**
 * Crea el bot de cada negocio: una copia del workflow plantilla de n8n, con su webhook, su token para leer
 * los datos del negocio y su calendario. Queda apagado hasta que el negocio conecta su WhatsApp.
 */
@Injectable()
export class BotProvisionerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BotProvisionerService.name);
  private readonly running = new Map<string, Promise<void>>();
  private sub?: Subscription;

  constructor(
    private readonly prisma: PrismaService,
    private readonly n8n: N8nClient,
    private readonly events: EventsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  get enabled() {
    return this.n8n.enabled && !!this.config.get('N8N_BOT_TEMPLATE_ID', { infer: true });
  }

  /** Apenas se registra un negocio, le preparamos el bot y el calendario en segundo plano. */
  onModuleInit() {
    this.sub = this.events
      .forAdmin()
      .pipe(filter((e) => e.type === 'organization.created'))
      .subscribe((e) => void this.ensure(e.orgId).catch((err) => this.logger.error(`Bot de ${e.orgId}: ${(err as Error).message}`)));
  }

  onModuleDestroy() {
    this.sub?.unsubscribe();
  }

  /** URL a la que Evolution tiene que mandar los mensajes de este negocio, o null si no hay bot. */
  webhookUrl(path: string) {
    return `${this.config.get('N8N_WEBHOOK_URL', { infer: true }).replace(/\/+$/, '')}/webhook/${path}`;
  }

  /** Idempotente: crea lo que falte (workflow, calendario). Devuelve el path del webhook, o null sin plantilla. */
  async ensure(orgId: string): Promise<string | null> {
    if (!this.enabled) return null;
    // Una sola vez a la vez por negocio: el alta y la pantalla del QR pueden llamarlo juntos.
    const pending = this.running.get(orgId);
    if (pending) await pending.catch(() => null);
    const job = this.provision(orgId);
    this.running.set(orgId, job);
    try {
      await job;
    } finally {
      if (this.running.get(orgId) === job) this.running.delete(orgId);
    }
    const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId }, select: { botWebhookPath: true } });
    return org.botWebhookPath;
  }

  private async provision(orgId: string) {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: orgId },
      select: { id: true, name: true, botWebhookPath: true, calendarId: true, users: { where: { role: 'CLIENT_OWNER' }, select: { email: true }, take: 1 } },
    });
    let path = org.botWebhookPath;
    if (!path) path = await this.createWorkflow(org.id, org.name, org.users[0]?.email ?? '');
    if (!org.calendarId) await this.createCalendar(orgId, path);
  }

  private async createWorkflow(orgId: string, name: string, ownerEmail: string): Promise<string> {
    const template = await this.n8n.getWorkflow(this.config.get('N8N_BOT_TEMPLATE_ID', { infer: true })!);
    const path = `nf-${randomBytes(12).toString('hex')}`;
    const token = randomBytes(24).toString('base64url');
    const filled = fillTemplate(template, {
      WEBHOOK_PATH: path,
      ORG_ID: orgId,
      BOT_TOKEN: token,
      NEGOCIO: name,
      OWNER_EMAIL: ownerEmail,
      INSTANCE: `nf-${orgId}`,
      PORTAL_URL: this.config.get('BOT_PORTAL_URL', { infer: true }).replace(/\/+$/, ''),
      EVOLUTION_URL: this.config.get('BOT_EVOLUTION_URL', { infer: true }).replace(/\/+$/, ''),
    });
    const { id } = await this.n8n.createWorkflow({
      name: `${BOT_AUTOMATION.name} · ${name}`,
      ...filled,
      settings: { executionOrder: 'v1', timezone: this.config.get('TIMEZONE', { infer: true }) },
    });
    try {
      // Activo solo para preparar el calendario; queda apagado hasta que conecta el WhatsApp.
      await this.n8n.setActive(id, true);
      await this.prisma.$transaction([
        this.prisma.automation.create({ data: { organizationId: orgId, n8nWorkflowId: id, status: 'BUILDING', ...BOT_AUTOMATION } }),
        this.prisma.organization.update({ where: { id: orgId }, data: { botWorkflowId: id, botWebhookPath: path, botTokenHash: hashToken(token) } }),
      ]);
    } catch (err) {
      await this.n8n.deleteWorkflow(id).catch(() => null);
      throw err;
    }
    this.logger.log(`Bot creado para ${orgId}: workflow ${id}`);
    return path;
  }

  /** El workflow crea el calendario con la cuenta de Google de NexoFlow y se lo comparte al dueño. */
  private async createCalendar(orgId: string, path: string) {
    const automation = await this.botAutomation(orgId);
    if (!automation) return;
    try {
      if (automation.status !== 'ACTIVE') await this.n8n.setActive(automation.n8nWorkflowId, true);
      const res = await this.n8n.callWebhook<{ calendarId?: string }>(`${path}-setup`, {});
      if (!res.calendarId) throw new Error('el workflow no devolvió el calendario');
      await this.prisma.organization.update({ where: { id: orgId }, data: { calendarId: res.calendarId } });
      this.logger.log(`Calendario creado para ${orgId}`);
    } catch (err) {
      // No frena nada: se reintenta cuando conecta el WhatsApp.
      this.logger.warn(`No pude crear el calendario de ${orgId}: ${(err as Error).message}`);
    } finally {
      if (automation.status !== 'ACTIVE') await this.n8n.setActive(automation.n8nWorkflowId, false).catch(() => null);
    }
  }

  /** WhatsApp conectado: el bot empieza a atender. */
  async start(orgId: string) {
    await this.setRunning(orgId, true);
  }

  /** WhatsApp desvinculado: el bot deja de atender hasta el próximo QR. */
  async stop(orgId: string) {
    await this.setRunning(orgId, false);
  }

  private async botAutomation(orgId: string) {
    const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { botWorkflowId: true } });
    return org?.botWorkflowId ? this.prisma.automation.findUnique({ where: { n8nWorkflowId: org.botWorkflowId } }) : null;
  }

  private async setRunning(orgId: string, on: boolean) {
    const automation = await this.botAutomation(orgId);
    if (!automation || !this.n8n.enabled) return;
    const status = on ? 'ACTIVE' : 'PAUSED';
    if (automation.status === status) return;
    await this.n8n.setActive(automation.n8nWorkflowId, on);
    await this.prisma.automation.update({ where: { id: automation.id }, data: { status } });
    this.events.publish({ orgId, type: 'automation.updated', data: { automationId: automation.id, status } });
  }
}
