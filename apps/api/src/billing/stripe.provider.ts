import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import type { Env } from '../config/env.js';

export const STRIPE = Symbol('STRIPE');

/** Cliente de Stripe, o null si no hay clave: el checkout responde 503 y el resto del portal funciona. */
export const stripeProvider = {
  provide: STRIPE,
  inject: [ConfigService],
  useFactory: (config: ConfigService<Env, true>): Stripe | null => {
    const key = config.get('STRIPE_SECRET_KEY', { infer: true });
    return key ? new Stripe(key, { appInfo: { name: 'nexoflow-portal' } }) : null;
  },
};
