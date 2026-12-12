import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { Roles } from '../auth/auth.decorators.js';
import {
  idSchema,
  linkAutomationSchema,
  resetPasswordSchema,
  setWorkflowActiveSchema,
  updateAutomationSchema,
  updateOrgSchema,
  updatePlanSchema,
  workflowIdSchema,
  type LinkAutomation,
  type ResetPassword,
  type SetWorkflowActive,
  type UpdateAutomation,
  type UpdateOrg,
  type UpdatePlan,
} from './admin.schemas.js';
import { AdminService } from './admin.service.js';
import { PlansAdminService } from './plans-admin.service.js';

@Controller('admin')
@Roles('ADMIN')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly plans: PlansAdminService,
  ) {}

  @Get('plans')
  listPlans() {
    return this.plans.list();
  }

  /** Cambia nombre, textos, límites o precios. Si cambia un monto, crea el precio nuevo en Stripe. */
  @Patch('plans/:id')
  updatePlan(@Param('id', { schema: idSchema }) id: string, @Body({ schema: updatePlanSchema }) body: UpdatePlan) {
    return this.plans.update(id, body);
  }

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('n8n/workflows')
  workflows() {
    return this.admin.n8nWorkflows();
  }

  /** Solo para workflows sin cliente; los de clientes se manejan con PATCH automations/:id. */
  @Patch('n8n/workflows/:id')
  setWorkflowActive(
    @Param('id', { schema: workflowIdSchema }) id: string,
    @Body({ schema: setWorkflowActiveSchema }) body: SetWorkflowActive,
  ) {
    return this.admin.setWorkflowActive(id, body.active);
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

  /** El admin le pone una contraseña nueva a un usuario de un cliente; sus sesiones abiertas se cierran. */
  @Patch('users/:id/password')
  @HttpCode(204)
  resetPassword(@Param('id', { schema: idSchema }) id: string, @Body({ schema: resetPasswordSchema }) body: ResetPassword) {
    return this.admin.resetPassword(id, body.password);
  }

  @Patch('automations/:id')
  updateAutomation(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateAutomationSchema }) body: UpdateAutomation,
  ) {
    return this.admin.updateAutomation(id, body);
  }
}
