import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { daysAgo, localDay } from '../common/dates.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Lo que ve el cliente en su panel: el valor que le dan sus automatizaciones, en números. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async summary(orgId: string) {
    const tz = this.config.get('TIMEZONE', { infer: true });
    const today = localDay(new Date(), tz);
    const from = daysAgo(today, 29);

    const automations = await this.prisma.automation.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: 'asc' },
      include: { metrics: { where: { date: { gte: from } } } },
    });

    const series = new Map<string, { date: string; runs: number; successes: number; errors: number }>();
    for (let i = 29; i >= 0; i--) {
      const d = daysAgo(today, i).toISOString().slice(0, 10);
      series.set(d, { date: d, runs: 0, successes: 0, errors: 0 });
    }

    let runs = 0;
    let successes = 0;
    let errors = 0;
    let minutesSaved = 0;
    let todayRuns = 0;
    const outcomes = new Map<string, number>();

    const items = automations.map((a) => {
      let aRuns = 0;
      let aSuccesses = 0;
      let aToday = 0;
      let aDuration = 0;
      for (const m of a.metrics) {
        const key = m.date.toISOString().slice(0, 10);
        const point = series.get(key);
        if (point) {
          point.runs += m.runs;
          point.successes += m.successes;
          point.errors += m.errors;
        }
        aRuns += m.runs;
        aSuccesses += m.successes;
        aDuration += m.totalDurationMs;
        if (key === today.toISOString().slice(0, 10)) aToday += m.runs;
        errors += m.errors;
      }
      runs += aRuns;
      successes += aSuccesses;
      todayRuns += aToday;
      minutesSaved += aSuccesses * a.minutesSavedPerRun;
      if (a.outcomeLabel) outcomes.set(a.outcomeLabel, (outcomes.get(a.outcomeLabel) ?? 0) + aSuccesses);
      return {
        id: a.id,
        name: a.name,
        description: a.description,
        status: a.status,
        outcomeLabel: a.outcomeLabel,
        minutesSavedPerRun: a.minutesSavedPerRun,
        lastRunAt: a.lastRunAt,
        runs30d: aRuns,
        successRate: aRuns ? aSuccesses / aRuns : null,
        avgDurationMs: aRuns ? Math.round(aDuration / aRuns) : null,
        today: aToday,
      };
    });

    return {
      range: { from: from.toISOString().slice(0, 10), to: today.toISOString().slice(0, 10) },
      totals: {
        runs,
        successes,
        errors,
        todayRuns,
        hoursSaved: Math.round((minutesSaved / 60) * 10) / 10,
        successRate: runs ? successes / runs : null,
        outcomes: [...outcomes].map(([label, count]) => ({ label, count })),
      },
      series: [...series.values()],
      automations: items,
    };
  }

  async recentRuns(orgId: string, take = 25) {
    const rows = await this.prisma.automationRun.findMany({
      where: { automation: { organizationId: orgId } },
      orderBy: { startedAt: 'desc' },
      take,
      include: { automation: { select: { name: true, outcomeLabel: true, minutesSavedPerRun: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      automationId: r.automationId,
      automationName: r.automation.name,
      outcomeLabel: r.automation.outcomeLabel,
      minutesSaved: r.status === 'SUCCESS' ? r.automation.minutesSavedPerRun : 0,
      status: r.status,
      startedAt: r.startedAt,
      durationMs: r.durationMs,
    }));
  }
}
