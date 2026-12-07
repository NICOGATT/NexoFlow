"use client";

import { motion } from "motion/react";
import { AlertTriangle, ExternalLink, Link2, Lock, Pause, Play, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PageTitle } from "@/components/shell";
import { ErrorNote, Spinner, StatusPill } from "@/components/ui";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/format";

interface WorkflowRow {
  id: string;
  name: string;
  active: boolean;
  tags: string[];
  isTemplate: boolean;
  nexoflow: boolean;
  automation: { id: string; name: string; status: string; organization: { id: string; name: string; status: string } } | null;
  outOfSync: boolean;
  lastExecution: { status: string; startedAt: string | null } | null;
}

interface WorkflowsResponse {
  enabled: boolean;
  editorUrl: string;
  workflows: WorkflowRow[];
}

interface OrgOption {
  id: string;
  name: string;
  automations: number;
  plan: { name: string };
}

const EXEC_TONE: Record<string, string> = { success: "text-ok", error: "text-bad", crashed: "text-bad", running: "text-sky-400", waiting: "text-warn" };
const EXEC_LABEL: Record<string, string> = { success: "bien", error: "con error", crashed: "con error", canceled: "cancelada", running: "corriendo", waiting: "esperando" };

export default function WorkflowsPage() {
  const [data, setData] = useState<WorkflowsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [linking, setLinking] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Solo cambia el estado después de la respuesta: se puede llamar desde el efecto inicial.
  const load = useCallback(
    () =>
      api<WorkflowsResponse>("/admin/n8n/workflows").then(
        (d) => {
          setData(d);
          setError(null);
        },
        (err: Error) => setError(`No pude leer n8n: ${err.message}`),
      ),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function refresh() {
    setLoading(true);
    await load();
    setLoading(false);
  }

  const rows = useMemo(() => (data?.workflows ?? []).filter((w) => all || w.nexoflow), [data, all]);
  const hidden = (data?.workflows.length ?? 0) - rows.length;
  const activeCount = data?.workflows.filter((w) => w.active).length ?? 0;

  async function toggle(w: WorkflowRow) {
    setBusy(w.id);
    setError(null);
    try {
      // Se decide por lo que dice n8n, que es lo que de verdad está corriendo.
      if (w.automation) await api(`/admin/automations/${w.automation.id}`, { method: "PATCH", json: { status: w.active ? "PAUSED" : "ACTIVE" } });
      else await api(`/admin/n8n/workflows/${w.id}`, { method: "PATCH", json: { active: !w.active } });
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <PageTitle
        title="Workflows"
        subtitle={data?.enabled ? `${data.workflows.length} en n8n · ${activeCount} activos` : undefined}
        right={
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl bg-white/5 p-1 text-sm" role="group" aria-label="Filtro">
              <button className={`rounded-lg px-3 py-1 ${!all ? "bg-white/10 text-white" : "text-mist-400 hover:text-white"}`} onClick={() => setAll(false)} aria-pressed={!all}>
                Solo NexoFlow
              </button>
              <button className={`rounded-lg px-3 py-1 ${all ? "bg-white/10 text-white" : "text-mist-400 hover:text-white"}`} onClick={() => setAll(true)} aria-pressed={all}>
                Todos
              </button>
            </div>
            <button className="btn btn-ghost px-2.5 py-1.5" onClick={() => void refresh()} disabled={loading} aria-label="Actualizar">
              {loading ? <Spinner className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}
            </button>
          </div>
        }
      />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {data && !data.enabled && (
        <div className="mb-4"><ErrorNote>La API no tiene N8N_API_KEY: no puedo listar ni prender workflows.</ErrorNote></div>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs text-mist-400">
            <tr className="border-b border-white/5">
              <th className="px-5 py-3 font-medium">Workflow</th>
              <th className="px-5 py-3 font-medium">Cliente</th>
              <th className="px-5 py-3 font-medium">En n8n</th>
              <th className="px-5 py-3 font-medium">Última ejecución</th>
              <th className="px-5 py-3 text-right font-medium">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {!data && !error
              ? [0, 1, 2].map((i) => (
                  <tr key={i}><td colSpan={5} className="px-5 py-2"><div className="skeleton h-8" /></td></tr>
                ))
              : rows.map((w, i) => (
                  <motion.tr key={w.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }} className="border-b border-white/5 align-top last:border-0 hover:bg-white/[.03]">
                    <td className="px-5 py-3">
                      <p className="font-medium">{w.name}</p>
                      <p className="font-mono text-xs text-mist-500">{w.id}{w.tags.length ? ` · ${w.tags.join(", ")}` : ""}</p>
                      {w.outOfSync && (
                        <p className="mt-1 inline-flex items-center gap-1 text-xs text-warn">
                          <AlertTriangle className="h-3.5 w-3.5" /> El portal dice {w.automation?.status === "ACTIVE" ? "activo" : "pausado"}: lo cambiaron directo en n8n
                        </p>
                      )}
                      {linking === w.id && <LinkForm workflow={w} onDone={async (ok) => { setLinking(null); if (ok) await load(); }} />}
                    </td>
                    <td className="px-5 py-3">
                      {w.automation ? (
                        <>
                          <Link href={`/admin/clientes/${w.automation.organization.id}`} className="hover:text-cyan-300">{w.automation.organization.name}</Link>
                          <p className="text-xs text-mist-500">{w.automation.name}</p>
                        </>
                      ) : w.isTemplate ? (
                        <span className="text-mist-400">Plantilla del bot</span>
                      ) : (
                        <span className="text-mist-500">Sin vincular</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <StatusPill status={w.active ? "ACTIVE" : "PAUSED"} label={w.active ? "Activo" : "Inactivo"} />
                    </td>
                    <td className="px-5 py-3">
                      {w.lastExecution?.startedAt ? (
                        <>
                          <p className="text-mist-200">{timeAgo(w.lastExecution.startedAt)}</p>
                          <p className={`text-xs ${EXEC_TONE[w.lastExecution.status] ?? "text-mist-500"}`}>{EXEC_LABEL[w.lastExecution.status] ?? w.lastExecution.status}</p>
                        </>
                      ) : (
                        <span className="text-mist-500">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1.5">
                        {w.isTemplate ? (
                          <span className="btn btn-ghost px-2.5 py-1.5 opacity-60" title="La plantilla no se activa: se copia para cada cliente">
                            <Lock className="h-4 w-4" />
                          </span>
                        ) : (
                          <button className="btn btn-ghost px-2.5 py-1.5" onClick={() => toggle(w)} disabled={busy === w.id || !data?.enabled} aria-label={w.active ? "Pausar" : "Activar"} title={w.active ? "Pausar" : "Activar"}>
                            {busy === w.id ? <Spinner className="h-4 w-4" /> : w.active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                          </button>
                        )}
                        {!w.automation && !w.isTemplate && (
                          <button className="btn btn-ghost px-2.5 py-1.5" onClick={() => setLinking(linking === w.id ? null : w.id)} aria-label="Vincular a un cliente" title="Vincular a un cliente">
                            <Link2 className="h-4 w-4" />
                          </button>
                        )}
                        <a className="btn btn-ghost px-2.5 py-1.5" href={`${data?.editorUrl}/workflow/${w.id}`} target="_blank" rel="noreferrer" aria-label="Abrir en n8n" title="Abrir en n8n">
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </div>
                    </td>
                  </motion.tr>
                ))}
          </tbody>
        </table>
        {data?.enabled && !rows.length && (
          <p className="p-8 text-center text-sm text-mist-400">
            {hidden ? "Ningún workflow de NexoFlow todavía. Ponele la etiqueta \"nexoflow\" en n8n o mirá todos." : "n8n no tiene workflows."}
          </p>
        )}
      </div>
      {!all && hidden > 0 && (
        <p className="mt-3 text-xs text-mist-500">
          {hidden} {hidden === 1 ? "workflow oculto" : "workflows ocultos"} (apagados, sin cliente ni etiqueta &quot;nexoflow&quot;).{" "}
          <button className="text-cyan-300 hover:underline" onClick={() => setAll(true)}>Ver todos</button>
        </p>
      )}
    </div>
  );
}

/** Vincula un workflow suelto a un cliente: desde ahí cuenta en su panel y se prende o apaga con su pago. */
function LinkForm({ workflow, onDone }: { workflow: WorkflowRow; onDone: (linked: boolean) => Promise<void> }) {
  const [orgs, setOrgs] = useState<OrgOption[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<OrgOption[]>("/admin/organizations").then(setOrgs).catch(() => setOrgs([]));
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSaving(true);
    setError(null);
    try {
      await api(`/admin/organizations/${f.get("org")}/automations`, {
        method: "POST",
        json: {
          name: f.get("name"),
          n8nWorkflowId: workflow.id,
          minutesSavedPerRun: Number(f.get("minutes") || 0),
          outcomeLabel: (f.get("outcome") as string) || undefined,
        },
      });
      await onDone(true);
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} onSubmit={submit} className="mt-3 max-w-md space-y-3 overflow-hidden rounded-xl border border-white/10 p-4">
      <div>
        <label className="label" htmlFor={`org-${workflow.id}`}>Cliente</label>
        {orgs && !orgs.length ? (
          <p className="text-sm text-mist-400">Todavía no hay clientes.</p>
        ) : (
          <select id={`org-${workflow.id}`} name="org" required className="input" disabled={!orgs}>
            {orgs?.map((o) => (
              <option key={o.id} value={o.id}>{o.name} · {o.plan.name}</option>
            ))}
          </select>
        )}
      </div>
      <div>
        <label className="label" htmlFor={`name-${workflow.id}`}>Nombre para el cliente</label>
        <input id={`name-${workflow.id}`} name="name" required minLength={2} defaultValue={workflow.name} className="input" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor={`min-${workflow.id}`}>Minutos ahorrados por ejecución</label>
          <input id={`min-${workflow.id}`} name="minutes" type="number" min={0} max={600} defaultValue={3} className="input" />
        </div>
        <div>
          <label className="label" htmlFor={`out-${workflow.id}`}>Resultado (plural)</label>
          <input id={`out-${workflow.id}`} name="outcome" className="input" placeholder="turnos agendados" />
        </div>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="flex gap-2">
        <button className="btn btn-primary py-1.5 text-sm" disabled={saving || !orgs?.length}>{saving ? <Spinner className="h-4 w-4" /> : "Vincular"}</button>
        <button type="button" className="btn btn-ghost py-1.5 text-sm" onClick={() => void onDone(false)}>Cancelar</button>
      </div>
    </motion.form>
  );
}
