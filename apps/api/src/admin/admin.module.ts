import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AutomationsModule } from '../automations/automations.module.js';
import { BillingModule } from '../billing/billing.module.js';
import { EventsModule } from '../events/events.module.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';
import { PlansAdminService } from './plans-admin.service.js';

@Module({
  imports: [EventsModule, AutomationsModule, AuthModule, BillingModule],
  controllers: [AdminController],
  providers: [AdminService, PlansAdminService],
})
export class AdminModule {}
