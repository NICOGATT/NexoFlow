import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InMemoryMailTransport, MailModule } from '@nestjs/mail';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';
import { PasswordResetService } from './password-reset.service.js';

const JWT_SECRET = 'x'.repeat(40);
const APP_URL = 'https://portal.test';

describe('PasswordResetService', () => {
  let service: PasswordResetService;
  let jwt: JwtService;
  let mailbox: InMemoryMailTransport;
  const user = { id: 'u1', name: 'Ada', email: 'ada@cliente.test', passwordHash: 'hash-viejo' };
  const prisma = { user: { findUnique: vi.fn() } };
  const auth = { setPassword: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    user.passwordHash = 'hash-viejo';
    prisma.user.findUnique.mockImplementation(({ where }: { where: { id?: string; email?: string } }) =>
      Promise.resolve(where.id === user.id || where.email === user.email ? { ...user } : null),
    );
    auth.setPassword.mockImplementation(() => {
      user.passwordHash = 'hash-nuevo';
      return Promise.resolve();
    });
    mailbox = new InMemoryMailTransport();
    jwt = new JwtService({ secret: JWT_SECRET });
    const config = { get: (k: string) => ({ JWT_SECRET, APP_URL })[k] };

    const moduleRef = await Test.createTestingModule({
      imports: [MailModule.forRoot({ transport: mailbox, from: 'NexoFlow <no-reply@nexoflow.test>' })],
      providers: [
        PasswordResetService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuthService, useValue: auth },
        { provide: JwtService, useValue: jwt },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();
    service = moduleRef.get(PasswordResetService);
  });

  async function tokenFromMail(): Promise<string> {
    mailbox.assertSent({ to: user.email });
    const link = mailbox.mails[0].link('/restablecer');
    expect(link.origin).toBe(APP_URL);
    return new URLSearchParams(link.hash.slice(1)).get('t')!;
  }

  it('no manda nada si el email no tiene cuenta', async () => {
    expect(await service.sendResetMail('nadie@cliente.test')).toBe(false);
    mailbox.assertNotSent();
  });

  it('manda el link y con él cambia la contraseña y devuelve una sesión', async () => {
    expect(await service.sendResetMail(user.email)).toBe(true);
    const token = await tokenFromMail();

    const session = await service.resetPassword(token, 'una-contraseña-nueva');
    expect(auth.setPassword).toHaveBeenCalledWith('u1', 'una-contraseña-nueva');
    expect((await jwt.verifyAsync<{ sub: string }>(session)).sub).toBe('u1');
  });

  it('el link sirve una sola vez', async () => {
    await service.sendResetMail(user.email);
    const token = await tokenFromMail();
    await service.resetPassword(token, 'una-contraseña-nueva');
    await expect(service.resetPassword(token, 'otra-contraseña-mas')).rejects.toThrow('venció o ya se usó');
  });

  it('una sesión no sirve como link, ni un link alterado', async () => {
    const session = await jwt.signAsync({ sub: 'u1' });
    await expect(service.resetPassword(session, 'una-contraseña-nueva')).rejects.toThrow('venció o ya se usó');
    await service.sendResetMail(user.email);
    const token = await tokenFromMail();
    await expect(service.resetPassword(`${token}x`, 'una-contraseña-nueva')).rejects.toThrow('venció o ya se usó');
    expect(auth.setPassword).not.toHaveBeenCalled();
  });

  it('el link no sirve como sesión', async () => {
    await service.sendResetMail(user.email);
    const token = await tokenFromMail();
    await expect(jwt.verifyAsync(token)).rejects.toThrow();
  });
});
