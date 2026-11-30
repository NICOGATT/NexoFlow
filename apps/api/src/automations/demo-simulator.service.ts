import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RunsService } from './runs.service.js';

/**
 * Solo desarrollo (DEMO_SIMULATOR=true): genera ejecuciones falsas para las automatizaciones
 * con id `demo-…`, así el panel en vivo se puede mostrar sin tráfico real en n8n.
 */
@Injectable()
export class DemoSimulatorService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(DemoSimulatorService.name);
  private timer?: NodeJS.Timeout;
  private seq = Date.now();

  constructor(
    private readonly prisma: PrismaService,
    private readonly runs: RunsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onApplicationBootstrap() {
    const on = this.config.get('DEMO_SIMULATOR', { infer: true });
    if (!on || this.config.get('NODE_ENV', { infer: true }) === 'production') return;
    this.logger.log('Simulador de ejecuciones demo encendido');
    const tick = () => {
      this.timer = setTimeout(async () => {
        await this.emitOne().catch((e) => this.logger.warn((e as Error).message));
        tick();
      }, 7000 + Math.random() * 9000);
    };
    tick();
  }

  onModuleDestroy() {
    clearTimeout(this.timer);
  }

  private async emitOne() {
    const candidates = await this.prisma.automation.findMany({
      where: { status: 'ACTIVE', n8nWorkflowId: { startsWith: 'demo-' }, organization: { status: 'ACTIVE' } },
      select: { id: true },
    });
    if (!candidates.length) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    const ok = Math.random() > 0.04;
    await this.runs.record(pick.id, [
      {
        externalId: String(++this.seq),
        status: ok ? 'SUCCESS' : 'ERROR',
        startedAt: new Date(),
        durationMs: 600 + Math.floor(Math.random() * 3200),
      },
    ]);
  }
}
