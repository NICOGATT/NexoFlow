import { Controller, ForbiddenException, Get, HttpCode, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import type { Env } from '../config/env.js';
import { BillingService } from './billing.service.js';

@Controller('billing')
@Roles('CLIENT_OWNER', 'CLIENT_MEMBER')
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Get('config')
  billingConfig() {
    return { stripeEnabled: this.billing.stripeEnabled, demoMode: this.demoAllowed() };
  }

  /** Solo el dueño de la cuenta paga. */
  @Post('checkout')
  @Roles('CLIENT_OWNER')
  @HttpCode(200)
  checkout(@CurrentUser() user: AuthUser) {
    return this.billing.createCheckout(user.organizationId!, user.email);
  }

  @Post('portal')
  @Roles('CLIENT_OWNER')
  @HttpCode(200)
  portal(@CurrentUser() user: AuthUser) {
    return this.billing.createPortal(user.organizationId!);
  }

  @Get('payments')
  payments(@CurrentUser() user: AuthUser) {
    return this.billing.listPayments(user.organizationId!);
  }

  /** Solo en desarrollo y sin Stripe configurado: activa la cuenta con un pago simulado. */
  @Post('demo-pay')
  @Roles('CLIENT_OWNER')
  @HttpCode(200)
  demoPay(@CurrentUser() user: AuthUser) {
    if (!this.demoAllowed()) throw new ForbiddenException();
    return this.billing.simulatePayment(user.organizationId!);
  }

  private demoAllowed() {
    return this.config.get('NODE_ENV', { infer: true }) === 'development' && !this.billing.stripeEnabled;
  }
}
