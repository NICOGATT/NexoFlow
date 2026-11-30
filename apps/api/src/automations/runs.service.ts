import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { localDay } from '../common/dates.js';
import type { Env } from '../config/env.js';
import { EventsService } from '../events/events.service.js';
import type { RunStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface RunInput {
  externalId: string;
  status: Exclude<RunStatus, 'RUNNING'>;
  startedAt: Date;
  durationMs: number;
}

/** Registra ejecuciones terminadas: métricas del día, feed del panel y evento en vivo. */
@Injectable()
export class RunsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async record(automationId: string, runs: RunInput[], cursor?: string) {
    if (runs.length === 0 && !cursor) return;
    const automation = await this.prisma.automation.findUniqueOrThrow({ where: { id: automationId } });
    const tz = this.config.get('TIMEZONE', { infer: true });

    const inserted: RunInput[] = [];
    await this.prisma.$transaction(async (tx) => {
      for (const run of runs) {
        const id = `${automation.n8nWorkflowId}:${run.externalId}`;
        const created = await tx.automationRun.createMany({
          data: [{ id, automationId, status: run.status, startedAt: run.startedAt, durationMs: run.durationMs }],
          skipDuplicates: true,
        });
        if (created.count === 0) continue; // ya registrada
        inserted.push(run);

        const ok = run.status === 'SUCCESS';
        await tx.dailyMetric.upsert({
          where: { automationId_date: { automationId, date: localDay(run.startedAt, tz) } },
          create: {
            automationId,
            date: localDay(run.startedAt, tz),
            runs: 1,
            successes: ok ? 1 : 0,
            errors: ok ? 0 : 1,
            totalDurationMs: run.durationMs,
          },
          update: {
            runs: { increment: 1 },
            successes: { increment: ok ? 1 : 0 },
            errors: { increment: ok ? 0 : 1 },
            totalDurationMs: { increment: run.durationMs },
          },
        });
      }
      const last = inserted.at(-1);
      await tx.automation.update({
        where: { id: automationId },
        data: {
          ...(cursor ? { lastExecutionId: cursor } : {}),
          ...(last ? { lastRunAt: last.startedAt } : {}),
        },
      });
    });

    for (const run of inserted) {
      this.events.publish({
        orgId: automation.organizationId,
        type: 'execution.created',
        data: {
          automationId,
          automationName: automation.name,
          outcomeLabel: automation.outcomeLabel,
          minutesSaved: run.status === 'SUCCESS' ? automation.minutesSavedPerRun : 0,
          status: run.status,
          startedAt: run.startedAt.toISOString(),
          durationMs: run.durationMs,
        },
      });
    }
  }

  /** Deja solo las últimas 200 ejecuciones por automatización: el historial largo vive en DailyMetric. */
  async prune(automationId: string) {
    const keep = await this.prisma.automationRun.findMany({
      where: { automationId },
      orderBy: { startedAt: 'desc' },
      skip: 200,
      take: 1,
      select: { startedAt: true },
    });
    if (keep[0]) {
      await this.prisma.automationRun.deleteMany({ where: { automationId, startedAt: { lte: keep[0].startedAt } } });
    }
  }
}
