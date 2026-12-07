import type { N8nExecution, N8nWorkflowSummary } from '../automations/n8n.client.js';

/** Etiqueta de n8n que marca un workflow como de NexoFlow aunque todavía no tenga cliente. */
export const NEXOFLOW_TAG = 'nexoflow';

export interface LinkedAutomation {
  id: string;
  name: string;
  status: string;
  n8nWorkflowId: string;
  organization: { id: string; name: string; status: string };
}

export interface WorkflowRow {
  id: string;
  name: string;
  active: boolean;
  tags: string[];
  updatedAt: string | null;
  isTemplate: boolean;
  /** Vinculado a un cliente, es la plantilla, está prendido, tiene la etiqueta "nexoflow" o se llama "NexoFlow …". */
  nexoflow: boolean;
  /** Compatibilidad con el selector de "Vincular un workflow". */
  linked: boolean;
  automation: { id: string; name: string; status: string; organization: { id: string; name: string; status: string } } | null;
  /** El portal y n8n no están de acuerdo en si está prendido (alguien lo cambió directo en n8n). */
  outOfSync: boolean;
  lastExecution: { status: N8nExecution['status']; startedAt: string | null } | null;
}

/**
 * Junta lo que dice n8n (si está prendido, sus ejecuciones) con lo que sabe el portal (de qué cliente es).
 * Primero los de clientes, después la plantilla y el resto, cada grupo por nombre.
 */
export function buildWorkflowRows(
  workflows: N8nWorkflowSummary[],
  automations: LinkedAutomation[],
  executions: N8nExecution[],
  templateId?: string,
): WorkflowRow[] {
  const byWorkflow = new Map(automations.map((a) => [a.n8nWorkflowId, a]));
  // Vienen las más nuevas primero: la primera de cada workflow es la última que corrió.
  const lastRun = new Map<string, N8nExecution>();
  for (const e of executions) if (!lastRun.has(e.workflowId)) lastRun.set(e.workflowId, e);

  const rows = workflows.map((w): WorkflowRow => {
    const a = byWorkflow.get(w.id);
    const isTemplate = !!templateId && w.id === templateId;
    const exec = lastRun.get(w.id);
    return {
      id: w.id,
      name: w.name,
      active: w.active,
      tags: w.tags,
      updatedAt: w.updatedAt,
      isTemplate,
      // Lo que está prendido siempre se muestra: corre en producción aunque todavía no tenga cliente.
      nexoflow: !!a || isTemplate || w.active || w.tags.some((t) => t.toLowerCase() === NEXOFLOW_TAG) || /^nexoflow\b/i.test(w.name),
      linked: !!a,
      automation: a ? { id: a.id, name: a.name, status: a.status, organization: a.organization } : null,
      // BUILDING y ERROR no dicen nada de si está prendido: solo se compara ACTIVE / PAUSED.
      outOfSync: !!a && ((a.status === 'ACTIVE' && !w.active) || (a.status === 'PAUSED' && w.active)),
      lastExecution: exec ? { status: exec.status, startedAt: exec.startedAt } : null,
    };
  });

  const group = (r: WorkflowRow) => (r.automation ? 0 : r.isTemplate ? 1 : 2);
  return rows.sort((x, y) => group(x) - group(y) || x.name.localeCompare(y.name, 'es'));
}
