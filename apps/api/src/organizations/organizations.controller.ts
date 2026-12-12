import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** Datos de la propia organización. El id sale siempre de la sesión, nunca de la URL. */
@Controller('me/organization')
@Roles('CLIENT_OWNER', 'CLIENT_MEMBER')
export class OrganizationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: user.organizationId! },
      include: { plan: true, subscription: true },
    });
    return {
      id: org.id,
      name: org.name,
      logoUrl: org.logoUrl,
      status: org.status,
      pastDueSince: org.pastDueSince,
      trialEndsAt: org.trialEndsAt,
      welcomeSeenAt: org.welcomeSeenAt,
      plan: {
        slug: org.plan.slug,
        name: org.plan.name,
        setupAmount: org.plan.setupAmount,
        monthlyAmount: org.plan.monthlyAmount,
        currency: org.plan.currency,
        automationLimit: org.plan.automationLimit,
      },
      subscription: org.subscription && {
        status: org.subscription.stripeStatus,
        currentPeriodEnd: org.subscription.currentPeriodEnd,
        cancelAtPeriodEnd: org.subscription.cancelAtPeriodEnd,
      },
    };
  }

  /** La animación de bienvenida se muestra una sola vez. */
  @Post('welcome-seen')
  @HttpCode(204)
  async welcomeSeen(@CurrentUser() user: AuthUser) {
    await this.prisma.organization.updateMany({
      where: { id: user.organizationId!, welcomeSeenAt: null },
      data: { welcomeSeenAt: new Date() },
    });
  }
}
