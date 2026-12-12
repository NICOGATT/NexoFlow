import { fillTemplate, hashToken, tokenMatches } from './bot-provisioner.service.js';
import { botContext, businessProfileSchema, readProfile } from './business.schema.js';

describe('fillTemplate', () => {
  const template = {
    nodes: [
      { id: 'a', name: 'WhatsApp', type: 'n8n-nodes-base.webhook', webhookId: 'plantilla', parameters: { path: '__WEBHOOK_PATH__' } },
      // Los marcadores van solo en valores de texto planos (no dentro de un JSON o código dentro de un string).
      { id: 'b', name: 'Config', type: 'n8n-nodes-base.set', parameters: { negocio: '__NEGOCIO__', token: 'Bearer __BOT_TOKEN__' } },
    ],
    connections: { WhatsApp: { main: [[{ node: 'Config', type: 'main', index: 0 }]] } },
  };

  it('completa los marcadores y da webhooks nuevos', () => {
    const out = fillTemplate(template, { WEBHOOK_PATH: 'nf-123', NEGOCIO: 'Aurora', BOT_TOKEN: 't0k' });
    expect(out.nodes[0].parameters).toEqual({ path: 'nf-123' });
    expect(out.nodes[0].webhookId).not.toBe('plantilla');
    expect(out.nodes[0].id).toBeUndefined();
    expect(out.nodes[1].parameters).toEqual({ negocio: 'Aurora', token: 'Bearer t0k' });
    expect(out.connections).toEqual(template.connections);
  });

  it('un nombre con comillas no rompe el JSON del workflow', () => {
    const out = fillTemplate(template, { WEBHOOK_PATH: 'p', NEGOCIO: 'Spa "Luz" \\ Sur', BOT_TOKEN: 't' });
    expect((out.nodes[1].parameters as { negocio: string }).negocio).toBe('Spa "Luz" \\ Sur');
  });

  it('avisa si la plantilla pide un dato que no le pasamos', () => {
    expect(() => fillTemplate(template, { WEBHOOK_PATH: 'p', NEGOCIO: 'n' })).toThrow('__BOT_TOKEN__');
  });
});

describe('token del bot', () => {
  it('solo acepta el token exacto', () => {
    const hash = hashToken('secreto');
    expect(tokenMatches('secreto', hash)).toBe(true);
    expect(tokenMatches('otro', hash)).toBe(false);
    expect(tokenMatches(undefined, hash)).toBe(false);
    expect(tokenMatches('secreto', null)).toBe(false);
  });
});

describe('datos del negocio', () => {
  it('arma el contexto con los nombres que usa el workflow', () => {
    const profile = businessProfileSchema.parse({
      rubro: 'peluquería',
      direccion: 'Av. Siempreviva 742',
      servicios: [{ nombre: 'Corte', duracionMin: 30, precio: 12000 }],
      horario: { '1': { abre: '09:00', cierra: '18:00' } },
    });
    expect(botContext({ name: 'Peluquería Sol', calendarId: 'cal@group' }, profile)).toEqual({
      negocio: 'Peluquería Sol',
      rubro: 'peluquería',
      negocio_texto: 'Dirección: Av. Siempreviva 742',
      servicios: [{ nombre: 'Corte', duracion_min: 30, precio: 12000, descripcion: '' }],
      horario: { '1': ['09:00', '18:00'] },
      calendarId: 'cal@group',
    });
  });

  it('rechaza un horario que cierra antes de abrir', () => {
    const res = businessProfileSchema.safeParse({ horario: { '2': { abre: '18:00', cierra: '09:00' } } });
    expect(res.success).toBe(false);
  });

  it('un perfil vacío o dañado no rompe al bot', () => {
    expect(readProfile(null).servicios).toEqual([]);
    expect(readProfile({ servicios: 'cualquier cosa' }).servicios).toEqual([]);
  });
});
