import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module.js';
import { AutomationLifecycleService } from './automation-lifecycle.service.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';
import { DemoSimulatorService } from './demo-simulator.service.js';
import { N8nSyncService } from './n8n-sync.service.js';
import { N8nClient } from './n8n.client.js';
import { RunsService } from './runs.service.js';

@Module({
  imports: [EventsModule],
  controllers: [DashboardController],
  providers: [N8nClient, RunsService, N8nSyncService, DashboardService, AutomationLifecycleService, DemoSimulatorService],
  exports: [N8nClient, DashboardService],
})
export class AutomationsModule {}
