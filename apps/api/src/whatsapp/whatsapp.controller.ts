import { Controller, Delete, Get, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, RequiresActiveAccount, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { WhatsappService } from './whatsapp.service.js';

/** El WhatsApp del propio negocio. El id sale de la sesión, nunca de la URL. */
@Controller('me/whatsapp')
@Roles('CLIENT_OWNER', 'CLIENT_MEMBER')
@RequiresActiveAccount()
export class WhatsappController {
  constructor(private readonly whatsapp: WhatsappService) {}

  /** La pantalla del QR lo consulta cada pocos segundos hasta que se conecta. */
  @Get()
  status(@CurrentUser() user: AuthUser) {
    return this.whatsapp.status(user.organizationId!);
  }

  @Post('connect')
  @Roles('CLIENT_OWNER')
  @HttpCode(200)
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  connect(@CurrentUser() user: AuthUser) {
    return this.whatsapp.connect(user.organizationId!);
  }

  @Delete()
  @Roles('CLIENT_OWNER')
  @HttpCode(204)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  disconnect(@CurrentUser() user: AuthUser) {
    return this.whatsapp.disconnect(user.organizationId!);
  }
}
