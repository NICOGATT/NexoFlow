import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { N8nClient, type N8nExecution } from './n8n.client.js';
import { RunsService, type RunInput } from './runs.service.js';

const FINISHED = new Set<N8nExecution['status']>(['success', 'error', 'crashed', 'canceled']);

/**
 * Cada N8N_SYNC_SECONDS lee las ejecuciones nuevas de cada workflow vinculado.
 * El cursor (lastExecutionId) avanza solo hasta la última ejecución tal que todas las anteriores ya
 * terminaron, así una ejecución larga no se pierde.
 */
export function pickNew(executions: N8nExecution[], cursor: string | null) {
  const after = cursor ? Number(cursor) : 0;
  const fresh = executions.filter((e) => Number(e.id) > after).sort((a, b) => Number(a.id) - Number(b.id));
  const done: N8nExecution[] = [];
  let nextCursor = cursor;
  let blocked = false;
  for (const e of fresh) {
    if (!FINISHED.has(e.status) || !e.startedAt) {
      blocked = true;
      continue;
    }
    done.push(e);
    if (!blocked) nextCursor = e.id;
  }
  return { done, nextCursor };
}

function toRun(e: N8nExecution): RunInput {
  const startedAt = new Date(e.startedAt!);
  const stoppedAt = e.stoppedAt ? new Date(e.stoppedAt) : startedAt;
  return {
    externalId: e.id,
    status: e.status === 'success' ? 'SUCCESS' : 'ERROR',
    startedAt,
    durationMs: Math.max(0, stoppedAt.getTime() - startedAt.getTime()),
  };
}

@Injectable()
export class N8nSyncService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(N8nSyncService.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly n8n: N8nClient,
    private readonly runs: RunsService,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onApplicationBootstrap() {
    if (!this.n8n.enabled) {
      this.logger.log('N8N_API_KEY vacía: la sincronización con n8n está apagada');
      return;
    }
    const seconds = this.config.get('N8N_SYNC_SECONDS', { infer: true });
    this.timer = setInterval(() => void this.syncAll(), seconds * 1000);
    void this.syncAll();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async syncAll() {
    if (this.running) return;
    this.running = true;
    try {
      const automations = await this.prisma.automation.findMany({
        where: { status: { in: ['ACTIVE', 'ERROR'] }, n8nWorkflowId: { not: { startsWith: 'demo-' } } },
        select: { id: true, n8nWorkflowId: true, lastExecutionId: true },
      });
      for (const a of automations) {
        try {
          const executions = await this.n8n.recentExecutions(a.n8nWorkflowId);
          const { done, nextCursor } = pickNew(executions, a.lastExecutionId);
          if (done.length || nextCursor !== a.lastExecutionId) {
            await this.runs.record(a.id, done.map(toRun), nextCursor ?? undefined);
            await this.runs.prune(a.id);
          }
        } catch (e) {
          this.logger.warn(`No pude leer ejecuciones del workflow ${a.n8nWorkflowId}: ${(e as Error).message}`);
        }
      }
    } finally {
      this.running = false;
    }
  }
}
