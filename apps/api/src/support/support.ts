import { Body, Controller, Get, Injectable, Module, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { EventsModule } from '../events/events.module.js';
import { EventsService } from '../events/events.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const idSchema = z.string().min(1).max(40);
const createTicketSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  body: z.string().trim().min(1).max(5000),
  automationId: z.string().max(40).optional(),
  priority: z.enum(['low', 'normal', 'high']).default('normal'),
});
const messageSchema = z.object({ body: z.string().trim().min(1).max(5000) });
const adminMessageSchema = messageSchema.extend({ internal: z.boolean().default(false) });
const statusSchema = z.object({ status: z.enum(['OPEN', 'WAITING_CLIENT', 'RESOLVED']) });

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
  ) {}

  list(orgId?: string) {
    return this.prisma.ticket.findMany({
      where: orgId ? { organizationId: orgId } : {},
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: { organization: { select: { id: true, name: true } }, _count: { select: { messages: true } } },
    });
  }

  /** Para el cliente: mismo filtro de organización y sin notas internas. */
  async get(id: string, orgId?: string) {
    const ticket = await this.prisma.ticket.findFirst({
      where: { id, ...(orgId ? { organizationId: orgId } : {}) },
      include: {
        organization: { select: { id: true, name: true } },
        messages: { where: orgId ? { internal: false } : {}, orderBy: { createdAt: 'asc' } },
      },
    });
    if (!ticket) throw new NotFoundException('No existe ese ticket');
    const authors = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(ticket.messages.map((m) => m.authorId))] } },
      select: { id: true, name: true, role: true },
    });
    const byId = new Map(authors.map((a) => [a.id, a]));
    return {
      ...ticket,
      messages: ticket.messages.map((m) => ({
        ...m,
        author: byId.get(m.authorId) ?? { id: m.authorId, name: 'Usuario', role: 'CLIENT_MEMBER' },
      })),
    };
  }

  async create(user: AuthUser, body: z.infer<typeof createTicketSchema>) {
    const orgId = user.organizationId!;
    if (body.automationId) {
      const own = await this.prisma.automation.count({ where: { id: body.automationId, organizationId: orgId } });
      if (!own) throw new NotFoundException('No existe esa automatización');
    }
    const ticket = await this.prisma.ticket.create({
      data: {
        organizationId: orgId,
        createdById: user.id,
        automationId: body.automationId,
        subject: body.subject,
        priority: body.priority,
        messages: { create: { authorId: user.id, body: body.body } },
      },
    });
    this.events.publish({ orgId, type: 'ticket.updated', data: { ticketId: ticket.id } });
    return ticket;
  }

  async reply(user: AuthUser, id: string, body: string, internal: boolean) {
    const isAdmin = user.role === 'ADMIN';
    const ticket = await this.prisma.ticket.findFirst({
      where: { id, ...(isAdmin ? {} : { organizationId: user.organizationId! }) },
    });
    if (!ticket) throw new NotFoundException('No existe ese ticket');
    const message = await this.prisma.ticketMessage.create({
      data: { ticketId: id, authorId: user.id, body, internal: isAdmin && internal },
    });
    await this.prisma.ticket.update({
      where: { id },
      data: { status: isAdmin ? (internal ? ticket.status : 'WAITING_CLIENT') : 'OPEN' },
    });
    if (!message.internal) this.events.publish({ orgId: ticket.organizationId, type: 'ticket.updated', data: { ticketId: id } });
    return message;
  }

  async setStatus(id: string, status: 'OPEN' | 'WAITING_CLIENT' | 'RESOLVED') {
    const ticket = await this.prisma.ticket.update({ where: { id }, data: { status } });
    this.events.publish({ orgId: ticket.organizationId, type: 'ticket.updated', data: { ticketId: id, status } });
    return ticket;
  }
}

@Controller('me/tickets')
@Roles('CLIENT_OWNER', 'CLIENT_MEMBER')
export class ClientSupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.support.list(user.organizationId!);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', { schema: idSchema }) id: string) {
    return this.support.get(id, user.organizationId!);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: createTicketSchema }) body: z.infer<typeof createTicketSchema>) {
    return this.support.create(user, body);
  }

  @Post(':id/messages')
  reply(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: messageSchema }) body: z.infer<typeof messageSchema>,
  ) {
    return this.support.reply(user, id, body.body, false);
  }
}

@Controller('admin/tickets')
@Roles('ADMIN')
export class AdminSupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  list() {
    return this.support.list();
  }

  @Get(':id')
  get(@Param('id', { schema: idSchema }) id: string) {
    return this.support.get(id);
  }

  @Post(':id/messages')
  reply(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: adminMessageSchema }) body: z.infer<typeof adminMessageSchema>,
  ) {
    return this.support.reply(user, id, body.body, body.internal);
  }

  @Patch(':id')
  setStatus(@Param('id', { schema: idSchema }) id: string, @Body({ schema: statusSchema }) body: z.infer<typeof statusSchema>) {
    return this.support.setStatus(id, body.status);
  }
}

@Module({
  imports: [EventsModule],
  controllers: [ClientSupportController, AdminSupportController],
  providers: [SupportService],
})
export class SupportModule {}
