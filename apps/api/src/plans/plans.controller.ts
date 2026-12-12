import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Public } from '../auth/auth.decorators.js';
import type { Env } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('plans')
export class PlansController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Planes públicos para la landing y el alta. No expone los price ids de Stripe. */
  @Public()
  @Get()
  async list() {
    const trialDays = this.config.get('TRIAL_DAYS', { infer: true });
    const plans = await this.prisma.plan.findMany({ where: { isPublic: true }, orderBy: { sortOrder: 'asc' } });
    return plans.map((p) => ({
      slug: p.slug,
      name: p.name,
      tagline: p.tagline,
      features: p.features,
      setupAmount: p.setupAmount,
      monthlyAmount: p.monthlyAmount,
      currency: p.currency,
      automationLimit: p.automationLimit,
      trialDays,
    }));
  }
}
