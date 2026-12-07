import { ConflictException } from '@nestjs/common';
import type { N8nExecution, N8nWorkflowSummary } from '../automations/n8n.client.js';
import { AdminService } from './admin.service.js';
import { buildWorkflowRows, type LinkedAutomation } from './workflows.js';

const wf = (id: string, name: string, active: boolean, tags: string[] = []): N8nWorkflowSummary => ({ id, name, active, tags, updatedAt: null });
const org = { id: 'org1', name: 'Estética Sol', status: 'ACTIVE' };
const automation = (n8nWorkflowId: string, status: string): LinkedAutomation => ({ id: `a-${n8nWorkflowId}`, name: 'Turnos', status, n8nWorkflowId, organization: org });
const exec = (workflowId: string, status: N8nExecution['status'], startedAt: string): N8nExecution => ({ id: startedAt, workflowId, status, startedAt, stoppedAt: startedAt });

describe('buildWorkflowRows', () => {
  it('junta n8n con el cliente de cada workflow y su última ejecución', () => {
    const rows = buildWorkflowRows(
      [wf('w1', 'Turnos · Estética Sol', true)],
      [automation('w1', 'ACTIVE')],
      // Las más nuevas primero, como las devuelve n8n.
      [exec('w1', 'error', '2026-12-07T10:00:00Z'), exec('w1', 'success', '2026-12-07T09:00:00Z')],
    );
    expect(rows[0]).toMatchObject({
      id: 'w1',
      linked: true,
      nexoflow: true,
      outOfSync: false,
      automation: { id: 'a-w1', organization: org },
      lastExecution: { status: 'error', startedAt: '2026-12-07T10:00:00Z' },
    });
  });

  it('marca desincronizado cuando alguien lo cambió directo en n8n', () => {
    const rows = buildWorkflowRows(
      [wf('on', 'A', true), wf('off', 'B', false), wf('new', 'C', false)],
      [automation('on', 'PAUSED'), automation('off', 'ACTIVE'), automation('new', 'BUILDING')],
      [],
    );
    expect(Object.fromEntries(rows.map((r) => [r.id, r.outOfSync]))).toEqual({ on: true, off: true, new: false });
  });

  it('reconoce la plantilla y los workflows de NexoFlow sin cliente', () => {
    const rows = buildWorkflowRows(
      [
        wf('t', 'Plantilla bot', false),
        wf('tag', 'Recordatorios', false, ['NexoFlow']),
        wf('n', 'NexoFlow · Reseñas', false),
        wf('on', 'Estética – Turnos', true),
        wf('x', 'HOLA MUNDO', false),
      ],
      [],
      [],
      't',
    );
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(byId.t).toMatchObject({ isTemplate: true, nexoflow: true });
    expect(byId.tag.nexoflow).toBe(true);
    expect(byId.n.nexoflow).toBe(true);
    // Prendido sin cliente: corre en producción, así que se muestra.
    expect(byId.on.nexoflow).toBe(true);
    expect(byId.x).toMatchObject({ nexoflow: false, linked: false, lastExecution: null });
  });

  it('ordena: clientes, plantilla y el resto', () => {
    const rows = buildWorkflowRows([wf('z', 'Zeta', false), wf('t', 'Plantilla', false), wf('c', 'Cliente', true)], [automation('c', 'ACTIVE')], [], 't');
    expect(rows.map((r) => r.id)).toEqual(['c', 't', 'z']);
  });
});

describe('AdminService.setWorkflowActive', () => {
  function service(linked: boolean) {
    const n8n = { setActive: vi.fn().mockResolvedValue(undefined) };
    const prisma = { automation: { findUnique: vi.fn().mockResolvedValue(linked ? { id: 'a1' } : null) } };
    const config = { get: (k: string) => ({ N8N_BOT_TEMPLATE_ID: 'tpl' })[k] };
    // Solo se usan prisma, n8n y config.
    const svc = new AdminService(prisma as never, n8n as never, {} as never, config as never, {} as never);
    return { svc, n8n };
  }

  it('prende en n8n un workflow sin cliente', async () => {
    const { svc, n8n } = service(false);
    await expect(svc.setWorkflowActive('w1', true)).resolves.toEqual({ id: 'w1', active: true });
    expect(n8n.setActive).toHaveBeenCalledWith('w1', true);
  });

  it('no toca la plantilla ni los workflows de clientes', async () => {
    const tpl = service(false);
    await expect(tpl.svc.setWorkflowActive('tpl', true)).rejects.toBeInstanceOf(ConflictException);
    const linked = service(true);
    await expect(linked.svc.setWorkflowActive('w1', false)).rejects.toBeInstanceOf(ConflictException);
    expect(tpl.n8n.setActive).not.toHaveBeenCalled();
    expect(linked.n8n.setActive).not.toHaveBeenCalled();
  });
});
