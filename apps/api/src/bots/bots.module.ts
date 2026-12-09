import { Module } from '@nestjs/common';
import { AutomationsModule } from '../automations/automations.module.js';
import { EventsModule } from '../events/events.module.js';
import { BotProvisionerService } from './bot-provisioner.service.js';
import { BotContextController, BusinessController } from './bots.controller.js';

@Module({
  imports: [EventsModule, AutomationsModule],
  controllers: [BotContextController, BusinessController],
  providers: [BotProvisionerService],
  exports: [BotProvisionerService],
})
export class BotsModule {}
