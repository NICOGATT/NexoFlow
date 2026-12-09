import { Body, Controller, Get, Headers, NotFoundException, Param, Put, UnauthorizedException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { CurrentUser, Public, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { tokenMatches } from './bot-provisioner.service.js';
import { botContext, businessProfileSchema, readProfile, type BusinessProfile } from './business.schema.js';

/** Lo que lee el workflow de cada negocio en cada mensaje. Se autentica con su propio token, no con sesión. */
@Controller('bot')
export class BotContextController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  // Todos los bots llegan desde la misma IP (n8n): el límite por IP los frenaría.
  @SkipThrottle()
  @Get(':orgId/context')
  async context(@Param('orgId') orgId: string, @Headers('x-bot-token') token: string | undefined) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { name: true, calendarId: true, businessProfile: true, botTokenHash: true },
    });
    // Misma respuesta si no existe o si el token no corresponde: no revela qué ids existen.
    if (!org || !tokenMatches(token, org.botTokenHash)) throw new UnauthorizedException();
    return botContext(org, readProfile(org.businessProfile));
  }
}

/** "Tu negocio": servicios, precios y horarios que usa el bot. */
@Controller('me/business')
@Roles('CLIENT_OWNER', 'CLIENT_MEMBER')
export class BusinessController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser): Promise<BusinessProfile> {
    const org = await this.prisma.organization.findUnique({ where: { id: user.organizationId! }, select: { businessProfile: true } });
    if (!org) throw new NotFoundException();
    return readProfile(org.businessProfile);
  }

  @Put()
  @Roles('CLIENT_OWNER')
  async save(@CurrentUser() user: AuthUser, @Body({ schema: businessProfileSchema }) body: BusinessProfile): Promise<BusinessProfile> {
    await this.prisma.organization.update({ where: { id: user.organizationId! }, data: { businessProfile: body } });
    return body;
  }
}
