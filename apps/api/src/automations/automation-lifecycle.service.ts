import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { filter, Subscription } from 'rxjs';
import { EventsService } from '../events/events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { N8nClient } from './n8n.client.js';

/**
 * Corta y reanuda los workflows según el estado de pago:
 * - SUSPENDED, CANCELED o fin de la prueba gratis: apaga en n8n las automatizaciones activas y las marca PAUSED.
 * - vuelve a ACTIVE: reactiva las que había pausado el sistema.
 */
@Injectable()
export class AutomationLifecycleService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AutomationLifecycleService.name);
  private sub?: Subscription;

  constructor(
    private readonly events: EventsService,
    private readonly prisma: PrismaService,
    private readonly n8n: N8nClient,
  ) {}

  onModuleInit() {
    this.sub = this.events
      .forAdmin()
      .pipe(filter((e) => e.type === 'account.status_changed'))
      .subscribe((e) => void this.onStatus(e.orgId, e.data as { from: string; to: string }));
  }

  onModuleDestroy() {
    this.sub?.unsubscribe();
  }

  private async onStatus(orgId: string, { from, to }: { from: string; to: string }) {
    // También corta cuando vence la prueba gratis sin pagar, y reanuda cuando paga.
    const cut = to === 'SUSPENDED' || to === 'CANCELED' || (from === 'TRIALING' && to === 'PENDING_PAYMENT');
    const resume = to === 'ACTIVE' && (from === 'SUSPENDED' || from === 'CANCELED' || from === 'PENDING_PAYMENT');
    if (!cut && !resume) return;

    const automations = await this.prisma.automation.findMany({
      where: { organizationId: orgId, status: cut ? 'ACTIVE' : 'PAUSED' },
    });
    for (const a of automations) {
      try {
        if (this.n8n.enabled && !a.n8nWorkflowId.startsWith('demo-')) await this.n8n.setActive(a.n8nWorkflowId, resume);
        await this.prisma.automation.update({ where: { id: a.id }, data: { status: resume ? 'ACTIVE' : 'PAUSED' } });
        this.events.publish({ orgId, type: 'automation.updated', data: { automationId: a.id, status: resume ? 'ACTIVE' : 'PAUSED' } });
      } catch (err) {
        this.logger.error(`No pude ${resume ? 'reactivar' : 'pausar'} ${a.n8nWorkflowId}: ${(err as Error).message}`);
      }
    }
  }
}
