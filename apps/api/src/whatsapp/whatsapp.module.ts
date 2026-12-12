import { Module } from '@nestjs/common';
import { BotsModule } from '../bots/bots.module.js';
import { EventsModule } from '../events/events.module.js';
import { EvolutionClient } from './evolution.client.js';
import { WhatsappController } from './whatsapp.controller.js';
import { WhatsappService } from './whatsapp.service.js';

@Module({
  imports: [EventsModule, BotsModule],
  controllers: [WhatsappController],
  providers: [EvolutionClient, WhatsappService],
})
export class WhatsappModule {}
