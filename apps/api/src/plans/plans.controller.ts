import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/auth.decorators.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('plans')
export class PlansController {
  constructor(private readonly prisma: PrismaService) {}

  /** Planes públicos para la landing y el alta. No expone los price ids de Stripe. */
  @Public()
  @Get()
  async list() {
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
    }));
  }
}
