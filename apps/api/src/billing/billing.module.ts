import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module.js';
import { BillingController } from './billing.controller.js';
import { BillingService } from './billing.service.js';
import { StripeWebhookController } from './stripe-webhook.controller.js';
import { STRIPE, stripeProvider } from './stripe.provider.js';

@Module({
  imports: [EventsModule],
  controllers: [BillingController, StripeWebhookController],
  providers: [stripeProvider, BillingService],
  exports: [STRIPE],
})
export class BillingModule {}
