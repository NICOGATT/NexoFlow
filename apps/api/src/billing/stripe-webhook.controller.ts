import {
  BadRequestException,
  Controller,
  Headers,
  HttpCode,
  Inject,
  Logger,
  Post,
  Req,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import Stripe from 'stripe';
import { Public } from '../auth/auth.decorators.js';
import type { Env } from '../config/env.js';
import { BillingService } from './billing.service.js';
import { STRIPE } from './stripe.provider.js';

@Controller('webhooks')
export class StripeWebhookController {
  private readonly logger = new Logger(StripeWebhookController.name);

  constructor(
    @Inject(STRIPE) private readonly stripe: Stripe | null,
    private readonly billing: BillingService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** La firma se verifica sobre los bytes crudos del body; sin firma válida no se toca nada. */
  @Public()
  @SkipThrottle()
  @Post('stripe')
  @HttpCode(200)
  async handle(@Req() req: RawBodyRequest<Request>, @Headers('stripe-signature') signature: string | undefined) {
    const secret = this.config.get('STRIPE_WEBHOOK_SECRET', { infer: true });
    if (!this.stripe || !secret) throw new ServiceUnavailableException('Webhooks de Stripe no configurados');
    if (!signature || !req.rawBody) throw new BadRequestException('Falta la firma');

    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(req.rawBody, signature, secret);
    } catch {
      throw new BadRequestException('Firma inválida');
    }

    const result = await this.billing.handleEvent(event);
    this.logger.log(`${event.type} ${event.id}: ${result}`);
    return { received: true };
  }
}
