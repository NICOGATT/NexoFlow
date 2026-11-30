import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { Roles } from '../auth/auth.decorators.js';
import {
  idSchema,
  linkAutomationSchema,
  updateAutomationSchema,
  updateOrgSchema,
  type LinkAutomation,
  type UpdateAutomation,
  type UpdateOrg,
} from './admin.schemas.js';
import { AdminService } from './admin.service.js';

@Controller('admin')
@Roles('ADMIN')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('n8n/workflows')
  workflows() {
    return this.admin.n8nWorkflows();
  }

  @Get('organizations')
  organizations() {
    return this.admin.organizations();
  }

  @Get('organizations/:id')
  organization(@Param('id', { schema: idSchema }) id: string) {
    return this.admin.organization(id);
  }

  @Patch('organizations/:id')
  updateOrganization(@Param('id', { schema: idSchema }) id: string, @Body({ schema: updateOrgSchema }) body: UpdateOrg) {
    return this.admin.updateOrganization(id, body);
  }

  @Post('organizations/:id/automations')
  linkAutomation(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: linkAutomationSchema }) body: LinkAutomation,
  ) {
    return this.admin.linkAutomation(id, body);
  }

  @Patch('automations/:id')
  updateAutomation(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateAutomationSchema }) body: UpdateAutomation,
  ) {
    return this.admin.updateAutomation(id, body);
  }
}
