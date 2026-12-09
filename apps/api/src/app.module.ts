import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module.js';
import { AccountStatusGuard } from './auth/account-status.guard.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthModule } from './auth/auth.module.js';
import { BotsModule } from './bots/bots.module.js';
import { AutomationsModule } from './automations/automations.module.js';
import { BillingModule } from './billing/billing.module.js';
import { validateEnv } from './config/env.js';
import { EventsModule } from './events/events.module.js';
import { AppMailModule } from './mail/mail.module.js';
import { OrganizationsModule } from './organizations/organizations.module.js';
import { PlansModule } from './plans/plans.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { SupportModule } from './support/support.js';
import { WhatsappModule } from './whatsapp/whatsapp.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    ScheduleModule.forRoot(),
    PrismaModule,
    AppMailModule,
    EventsModule,
    AuthModule,
    PlansModule,
    OrganizationsModule,
    BillingModule,
    AutomationsModule,
    AdminModule,
    SupportModule,
    WhatsappModule,
    BotsModule,
  ],
  providers: [
    // Orden: límite de requests → sesión → estado de pago.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: AccountStatusGuard },
  ],
})
export class AppModule {}
