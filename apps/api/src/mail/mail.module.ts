import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LogMailTransport, MailModule, ResendTransport, SmtpTransport, type MailTransport } from '@nestjs/mail';
import type { Env } from '../config/env.js';

function transportFor(config: ConfigService<Env, true>): MailTransport {
  switch (config.get('MAIL_TRANSPORT', { infer: true })) {
    case 'smtp':
      return new SmtpTransport({ url: config.get('SMTP_URL', { infer: true }) });
    case 'resend':
      return new ResendTransport({ apiKey: config.get('RESEND_API_KEY', { infer: true }) });
    default:
      // Sin proveedor: el mail queda en la consola. En producción no se escribe el cuerpo, que trae el link.
      return new LogMailTransport({ body: config.get('NODE_ENV', { infer: true }) !== 'production' });
  }
}

/** Mailer global (`Mailer` de @nestjs/mail). El proveedor sale de MAIL_TRANSPORT. */
@Module({
  imports: [
    MailModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        transport: transportFor(config),
        from: config.get('MAIL_FROM', { infer: true }),
      }),
    }),
  ],
})
export class AppMailModule {}
