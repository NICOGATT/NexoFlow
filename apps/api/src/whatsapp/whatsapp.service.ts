import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { BotProvisionerService } from '../bots/bot-provisioner.service.js';
import { EventsService } from '../events/events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EvolutionClient } from './evolution.client.js';

export type WhatsappState = 'unavailable' | 'none' | 'pending' | 'connected';

export interface WhatsappStatus {
  state: WhatsappState;
  /** Número vinculado, solo dígitos. */
  number: string | null;
  connectedAt: Date | null;
  /** Imagen del QR (data URL) mientras se está vinculando. */
  qr?: string | null;
}

/** El nombre de la instancia sale del id de la organización: nunca de lo que mande el navegador. */
export const instanceNameFor = (orgId: string) => `nf-${orgId}`;

@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly evolution: EvolutionClient,
    private readonly events: EventsService,
    private readonly bots: BotProvisionerService,
  ) {}

  /** Estado actual. Si Evolution dice que se conectó (o se desconectó), lo deja registrado. */
  async status(orgId: string): Promise<WhatsappStatus> {
    const org = await this.load(orgId);
    if (!this.evolution.enabled) return { state: 'unavailable', number: org.whatsappNumber, connectedAt: org.whatsappConnectedAt };
    if (!org.whatsappInstance) return { state: 'none', number: null, connectedAt: null };

    const state = await this.evolution.state(org.whatsappInstance);
    if (state === 'open') {
      if (!org.whatsappConnectedAt) return this.markConnected(orgId, org.whatsappInstance);
      return { state: 'connected', number: org.whatsappNumber, connectedAt: org.whatsappConnectedAt };
    }
    if (org.whatsappConnectedAt) {
      // Lo desvincularon desde el teléfono: hay que volver a escanear.
      await this.prisma.organization.update({ where: { id: orgId }, data: { whatsappConnectedAt: null } });
      this.publish(orgId, { connected: false });
      await this.bots.stop(orgId).catch((e) => this.logger.warn(`No pude pausar el bot de ${orgId}: ${(e as Error).message}`));
    }
    return { state: state === 'missing' ? 'none' : 'pending', number: null, connectedAt: null };
  }

  /** Crea la instancia si hace falta y devuelve un QR para escanear. */
  async connect(orgId: string): Promise<WhatsappStatus> {
    const current = await this.status(orgId);
    if (current.state === 'connected') return current;

    // Su bot tiene que existir antes, para que los mensajes vayan directo a su workflow.
    const path = await this.bots.ensure(orgId).catch((e) => {
      this.logger.warn(`No pude preparar el bot de ${orgId}: ${(e as Error).message}`);
      return null;
    });
    const webhook = path ? this.bots.webhookUrl(path) : undefined;

    const org = await this.load(orgId);
    const name = instanceNameFor(orgId);
    let qr: string | null;
    if (org.whatsappInstance && current.state === 'pending') {
      if (webhook) await this.evolution.setWebhook(org.whatsappInstance, webhook);
      qr = await this.evolution.qr(org.whatsappInstance);
    } else {
      qr = await this.evolution.createInstance(name, webhook);
      await this.prisma.organization.update({ where: { id: orgId }, data: { whatsappInstance: name, whatsappConnectedAt: null } });
    }
    // Entre pedir el QR y ahora pudo haberse conectado.
    if (!qr) return this.status(orgId);
    return { state: 'pending', number: null, connectedAt: null, qr };
  }

  /** Desvincula el número. La instancia queda para volver a conectar con otro QR. */
  async disconnect(orgId: string): Promise<void> {
    const org = await this.load(orgId);
    if (org.whatsappInstance) await this.evolution.logout(org.whatsappInstance);
    await this.prisma.organization.update({
      where: { id: orgId },
      data: { whatsappConnectedAt: null, whatsappNumber: null },
    });
    this.publish(orgId, { connected: false });
    await this.bots.stop(orgId).catch((e) => this.logger.warn(`No pude pausar el bot de ${orgId}: ${(e as Error).message}`));
  }

  private async markConnected(orgId: string, instance: string): Promise<WhatsappStatus> {
    const number = await this.evolution.ownerNumber(instance);
    const org = await this.load(orgId);

    // Una sola prueba gratis por número de WhatsApp.
    if (number && org.status === 'TRIALING') {
      const other = await this.prisma.organization.findFirst({
        where: { id: { not: orgId }, whatsappNumber: number },
        select: { id: true },
      });
      if (other) {
        await this.evolution.logout(instance);
        this.logger.warn(`Organización ${orgId}: el número ya se usó en otra cuenta`);
        throw new ConflictException('Ese WhatsApp ya está vinculado a otra cuenta de NexoFlow. Usá otro número o escribinos.');
      }
    }

    const connectedAt = new Date();
    await this.prisma.organization.update({ where: { id: orgId }, data: { whatsappNumber: number, whatsappConnectedAt: connectedAt } });
    this.publish(orgId, { connected: true });
    // El bot empieza a atender. Si n8n falla, el WhatsApp queda conectado igual y se ve en el panel del admin.
    await this.bots.start(orgId).catch((e) => this.logger.error(`No pude prender el bot de ${orgId}: ${(e as Error).message}`));
    return { state: 'connected', number, connectedAt };
  }

  private load(orgId: string) {
    return this.prisma.organization.findUniqueOrThrow({
      where: { id: orgId },
      select: { status: true, whatsappInstance: true, whatsappNumber: true, whatsappConnectedAt: true },
    });
  }

  private publish(orgId: string, data: { connected: boolean }) {
    this.events.publish({ orgId, type: 'whatsapp.updated', data });
  }
}
