import { ConflictException } from '@nestjs/common';
import type { BotProvisionerService } from '../bots/bot-provisioner.service.js';
import type { EventsService } from '../events/events.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ownerDigits, type EvolutionClient, type EvolutionState } from './evolution.client.js';
import { WhatsappService } from './whatsapp.service.js';

interface Org {
  id: string;
  status: string;
  whatsappInstance: string | null;
  whatsappNumber: string | null;
  whatsappConnectedAt: Date | null;
}

function setup(state: EvolutionState, orgs: Org[], owner = '5491122334455') {
  const byId = new Map(orgs.map((o) => [o.id, o]));
  const prisma = {
    organization: {
      findUniqueOrThrow: vi.fn(async ({ where }: { where: { id: string } }) => ({ ...byId.get(where.id)! })),
      findFirst: vi.fn(async ({ where }: { where: { id: { not: string }; whatsappNumber: string } }) =>
        orgs.find((o) => o.id !== where.id.not && o.whatsappNumber === where.whatsappNumber) ?? null,
      ),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<Org> }) =>
        Object.assign(byId.get(where.id)!, data),
      ),
    },
  };
  const evolution = {
    enabled: true,
    state: vi.fn(async () => state),
    ownerNumber: vi.fn(async () => owner),
    createInstance: vi.fn(async () => 'data:image/png;base64,QR1'),
    qr: vi.fn(async () => 'data:image/png;base64,QR2'),
    logout: vi.fn(async () => undefined),
    setWebhook: vi.fn(async () => undefined),
  };
  const events = { publish: vi.fn() };
  const bots = {
    ensure: vi.fn(async () => 'nf-bot'),
    webhookUrl: (p: string) => `http://n8n/webhook/${p}`,
    start: vi.fn(async () => undefined),
    stop: vi.fn(async () => undefined),
  };
  const service = new WhatsappService(
    prisma as unknown as PrismaService,
    evolution as unknown as EvolutionClient,
    events as unknown as EventsService,
    bots as unknown as BotProvisionerService,
  );
  return { service, prisma, evolution, events, bots, byId };
}

const org = (over: Partial<Org> = {}): Org => ({
  id: 'o1',
  status: 'TRIALING',
  whatsappInstance: null,
  whatsappNumber: null,
  whatsappConnectedAt: null,
  ...over,
});

describe('WhatsappService', () => {
  it('la primera vez crea la instancia con el id de la organización y devuelve el QR', async () => {
    const { service, evolution, byId } = setup('missing', [org()]);
    const res = await service.connect('o1');
    expect(evolution.createInstance).toHaveBeenCalledWith('nf-o1', 'http://n8n/webhook/nf-bot');
    expect(res).toMatchObject({ state: 'pending', qr: 'data:image/png;base64,QR1' });
    expect(byId.get('o1')!.whatsappInstance).toBe('nf-o1');
  });

  it('si ya hay instancia esperando, pide un QR nuevo sin crear otra', async () => {
    const { service, evolution } = setup('connecting', [org({ whatsappInstance: 'nf-o1' })]);
    const res = await service.connect('o1');
    expect(evolution.createInstance).not.toHaveBeenCalled();
    expect(res.qr).toBe('data:image/png;base64,QR2');
  });

  it('al escanear guarda el número y avisa al panel', async () => {
    const { service, byId, events, bots } = setup('open', [org({ whatsappInstance: 'nf-o1' })]);
    const res = await service.status('o1');
    expect(res).toMatchObject({ state: 'connected', number: '5491122334455' });
    expect(byId.get('o1')!.whatsappConnectedAt).toBeInstanceOf(Date);
    expect(events.publish).toHaveBeenCalledWith({ orgId: 'o1', type: 'whatsapp.updated', data: { connected: true } });
    expect(bots.start).toHaveBeenCalledWith('o1');
  });

  it('un número que ya está en otra cuenta no puede usar otra prueba gratis', async () => {
    const { service, evolution, byId, bots } = setup('open', [
      org({ whatsappInstance: 'nf-o1' }),
      org({ id: 'o2', status: 'ACTIVE', whatsappNumber: '5491122334455' }),
    ]);
    await expect(service.status('o1')).rejects.toBeInstanceOf(ConflictException);
    expect(evolution.logout).toHaveBeenCalledWith('nf-o1');
    expect(byId.get('o1')!.whatsappConnectedAt).toBeNull();
    expect(bots.start).not.toHaveBeenCalled();
  });

  it('si lo desvinculan desde el teléfono, vuelve a pedir QR', async () => {
    const { service, byId, bots } = setup('close', [
      org({ whatsappInstance: 'nf-o1', whatsappNumber: '549', whatsappConnectedAt: new Date() }),
    ]);
    const res = await service.status('o1');
    expect(res.state).toBe('pending');
    expect(byId.get('o1')!.whatsappConnectedAt).toBeNull();
    expect(bots.stop).toHaveBeenCalledWith('o1');
  });
});

describe('ownerDigits', () => {
  it('saca el número del jid de WhatsApp', () => {
    expect(ownerDigits('5491122334455@s.whatsapp.net')).toBe('5491122334455');
    expect(ownerDigits('5491122334455:12@s.whatsapp.net')).toBe('5491122334455');
    expect(ownerDigits(null)).toBeNull();
  });
});
