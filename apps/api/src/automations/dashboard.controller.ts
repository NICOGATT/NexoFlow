import { Controller, Get } from '@nestjs/common';
import { CurrentUser, RequiresActiveAccount, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { DashboardService } from './dashboard.service.js';

/** Panel del cliente. Requiere el pago al día: si no, 402 y el front lo manda a regularizar. */
@Controller('me')
@Roles('CLIENT_OWNER', 'CLIENT_MEMBER')
@RequiresActiveAccount()
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('dashboard')
  summary(@CurrentUser() user: AuthUser) {
    return this.dashboard.summary(user.organizationId!);
  }

  @Get('runs')
  runs(@CurrentUser() user: AuthUser) {
    return this.dashboard.recentRuns(user.organizationId!);
  }
}
