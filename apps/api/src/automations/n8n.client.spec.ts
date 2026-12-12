import type { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { N8nClient } from './n8n.client.js';

const config = { get: (k: string) => ({ N8N_URL: 'http://n8n:5678', N8N_API_KEY: 'k' })[k] } as unknown as ConfigService<Env, true>;
const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

describe('N8nClient.callWebhook', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('espera a que n8n registre el webhook recién activado', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(reply(404)).mockResolvedValueOnce(reply(200, { calendarId: 'cal' }));
    vi.stubGlobal('fetch', fetch);
    const res = new N8nClient(config).callWebhook<{ calendarId: string }>('nf-x-setup', {});
    await vi.runAllTimersAsync();
    await expect(res).resolves.toEqual({ calendarId: 'cal' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('un error que no es 404 no se reintenta', async () => {
    const fetch = vi.fn().mockResolvedValue(reply(500));
    vi.stubGlobal('fetch', fetch);
    await expect(new N8nClient(config).callWebhook('p', {})).rejects.toThrow('500');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('se rinde si el webhook nunca aparece', async () => {
    const fetch = vi.fn().mockImplementation(async () => reply(404));
    vi.stubGlobal('fetch', fetch);
    const res = new N8nClient(config).callWebhook('p', {}, 3);
    const check = expect(res).rejects.toThrow('404');
    await vi.runAllTimersAsync();
    await check;
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});
