"use client";

import { motion } from "motion/react";
import { ArrowLeft, Check, KeyRound, Link2, MessageCircle, Pause, Play, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PageTitle } from "@/components/shell";
import { ErrorNote, Spinner, StatusPill } from "@/components/ui";
import { api } from "@/lib/api";
import { date, money, timeAgo } from "@/lib/format";

interface OrgDetail {
  id: string;
  name: string;
  country: string;
  status: string;
  internalNotes: string | null;
  createdAt: string;
  trialEndsAt: string | null;
  whatsappNumber: string | null;
  whatsappConnectedAt: string | null;
  plan: { name: string; setupAmount: number; monthlyAmount: number; currency: string; automationLimit: number };
  subscription: { stripeStatus: string; currentPeriodEnd: string; cancelAtPeriodEnd: boolean } | null;
  users: { id: string; name: string; email: string; role: string; lastLoginAt: string | null }[];
  automations: { id: string; name: string; status: string; n8nWorkflowId: string; minutesSavedPerRun: number; outcomeLabel: string | null; lastRunAt: string | null }[];
  payments: { id: string; kind: string; total: number; currency: string; status: string; paidAt: string | null; createdAt: string }[];
}

export default function OrgDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [org, setOrg] = useState<OrgDetail | null>(null);
  const [notes, setNotes] = useState("");
  const [savedNotes, setSavedNotes] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api<OrgDetail>(`/admin/organizations/${id}`).then((o) => {
        setOrg(o);
        setNotes(o.internalNotes ?? "");
      }),
    [id],
  );
  useEffect(() => {
    void load().catch(() => setError("No pude cargar el cliente"));
  }, [load]);

  async function toggle(a: OrgDetail["automations"][number]) {
    setBusy(a.id);
    setError(null);
    try {
      await api(`/admin/automations/${a.id}`, { method: "PATCH", json: { status: a.status === "ACTIVE" ? "PAUSED" : "ACTIVE" } });
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function saveNotes() {
    await api(`/admin/organizations/${id}`, { method: "PATCH", json: { internalNotes: notes || null } });
    setSavedNotes(true);
    setTimeout(() => setSavedNotes(false), 1800);
  }

  if (!org) return error ? <ErrorNote>{error}</ErrorNote> : <div className="skeleton h-96" />;

  return (
    <div>
      <Link href="/admin/clientes" className="mb-4 inline-flex items-center gap-2 text-sm text-mist-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Clientes
      </Link>
      <PageTitle
        title={org.name}
        subtitle={`Plan ${org.plan.name} · ${money(org.plan.monthlyAmount, org.plan.currency)}/mes · cliente desde ${date(org.createdAt)}${
          org.status === "TRIALING" && org.trialEndsAt ? ` · prueba hasta el ${date(org.trialEndsAt)}` : ""
        }`}
        right={<StatusPill status={org.status} />}
      />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Automatizaciones</h2>
            <span className="text-xs text-mist-400">{org.automations.length}/{org.plan.automationLimit} del plan</span>
          </div>
          <ul className="mt-4 space-y-2">
            {org.automations.map((a) => (
              <motion.li key={a.id} layout className="flex items-center gap-3 rounded-xl bg-ink-950/50 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{a.name}</p>
                  <p className="truncate font-mono text-xs text-mist-500">
                    {a.n8nWorkflowId} · {a.lastRunAt ? `última ${timeAgo(a.lastRunAt)}` : "sin ejecuciones"}
                  </p>
                </div>
                <StatusPill status={a.status} />
                <button className="btn btn-ghost px-2.5 py-1.5" onClick={() => toggle(a)} disabled={busy === a.id} aria-label={a.status === "ACTIVE" ? "Pausar" : "Activar"}>
                  {busy === a.id ? <Spinner className="h-4 w-4" /> : a.status === "ACTIVE" ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
              </motion.li>
            ))}
            {!org.automations.length && <li className="text-sm text-mist-400">Todavía no hay automatizaciones vinculadas.</li>}
          </ul>
          {org.automations.length < org.plan.automationLimit && <LinkWorkflow orgId={org.id} onLinked={load} />}
        </section>

        <div className="space-y-4">
          <section className="card flex items-center gap-3 p-5">
            <span className={`grid h-10 w-10 place-items-center rounded-xl ${org.whatsappConnectedAt ? "bg-ok/12 text-ok" : "bg-mist-400/10 text-mist-400"}`}>
              <MessageCircle className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-semibold">WhatsApp</h2>
              <p className="text-sm text-mist-400">
                {org.whatsappConnectedAt
                  ? `+${org.whatsappNumber ?? ""} · conectado ${timeAgo(org.whatsappConnectedAt)}`
                  : "Todavía no escaneó el QR"}
              </p>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Notas internas</h2>
            <p className="text-xs text-mist-500">El cliente nunca las ve.</p>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} className="input mt-3 resize-y" />
            <button className="btn btn-ghost mt-2 py-1.5 text-sm" onClick={saveNotes}>{savedNotes ? "Guardado ✓" : "Guardar"}</button>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Usuarios</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {org.users.map((u) => (
                <li key={u.id}>
                  {u.name} <span className="text-mist-500">· {u.email}</span>
                  <p className="text-xs text-mist-500">{u.lastLoginAt ? `entró ${timeAgo(u.lastLoginAt)}` : "nunca entró"}</p>
                  <ResetPassword userId={u.id} />
                </li>
              ))}
            </ul>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Pagos</h2>
            {org.subscription && (
              <p className="mt-1 text-xs text-mist-400">Stripe: {org.subscription.stripeStatus} · próximo {date(org.subscription.currentPeriodEnd)}</p>
            )}
            <ul className="mt-3 space-y-2 text-sm">
              {org.payments.map((p) => (
                <li key={p.id} className="flex justify-between gap-3">
                  <span className="text-mist-200">{date(p.paidAt ?? p.createdAt)}</span>
                  <span className={`tabular-nums ${p.status === "PAID" ? "" : "text-bad"}`}>{money(p.total, p.currency)}</span>
                </li>
              ))}
              {!org.payments.length && <li className="text-mist-400">Sin pagos.</li>}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

/** Contraseña aleatoria fácil de dictar: sin 0/O ni 1/l/I. */
function randomPassword(length = 14): string {
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

/** El admin le pone una contraseña nueva a un usuario del cliente, para pasársela por WhatsApp o mail. */
function ResetPassword({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api(`/admin/users/${userId}/password`, { method: "PATCH", json: { password } });
      setSaved(password);
      setPassword("");
      setOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function copy(text: string) {
    await navigator.clipboard.writeText(text).catch(() => null);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  if (!open) {
    return (
      <div className="mt-1.5">
        {saved && (
          <p className="mb-1.5 flex flex-wrap items-center gap-2 text-xs text-ok" role="status">
            <Check className="h-3.5 w-3.5" /> Contraseña nueva: <code className="rounded bg-ink-950/60 px-1.5 py-0.5 font-mono text-mist-50">{saved}</code>
            <button className="text-cyan-300 hover:underline" onClick={() => copy(saved)}>{copied ? "Copiada" : "Copiar"}</button>
          </p>
        )}
        <button className="inline-flex items-center gap-1.5 text-xs text-cyan-300 hover:underline" onClick={() => { setOpen(true); setSaved(null); setPassword(randomPassword()); }}>
          <KeyRound className="h-3.5 w-3.5" /> Cambiar contraseña
        </button>
      </div>
    );
  }

  return (
    <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} onSubmit={submit} className="mt-2 space-y-2 overflow-hidden rounded-xl border border-white/10 p-3">
      <label className="label" htmlFor={`pw-${userId}`}>Contraseña nueva</label>
      <div className="flex gap-2">
        <input
          id={`pw-${userId}`}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={10}
          maxLength={200}
          autoComplete="off"
          className="input font-mono"
        />
        <button type="button" className="btn btn-ghost px-2.5" onClick={() => setPassword(randomPassword())} aria-label="Generar otra">
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>
      <p className="text-xs text-mist-500">Mínimo 10 caracteres. El cliente queda deslogueado y entra con esta.</p>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="flex gap-2">
        <button className="btn btn-primary py-1.5 text-sm" disabled={saving}>{saving ? <Spinner className="h-4 w-4" /> : "Guardar"}</button>
        <button type="button" className="btn btn-ghost py-1.5 text-sm" onClick={() => setOpen(false)}>Cancelar</button>
      </div>
    </motion.form>
  );
}

function LinkWorkflow({ orgId, onLinked }: { orgId: string; onLinked: () => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [workflows, setWorkflows] = useState<{ enabled: boolean; workflows: { id: string; name: string; active: boolean; linked: boolean }[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && !workflows) api<typeof workflows>("/admin/n8n/workflows").then(setWorkflows).catch(() => setWorkflows({ enabled: false, workflows: [] }));
  }, [open, workflows]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSaving(true);
    setError(null);
    try {
      await api(`/admin/organizations/${orgId}/automations`, {
        method: "POST",
        json: {
          name: f.get("name"),
          n8nWorkflowId: f.get("n8nWorkflowId"),
          minutesSavedPerRun: Number(f.get("minutes") || 0),
          outcomeLabel: (f.get("outcome") as string) || undefined,
        },
      });
      setOpen(false);
      await onLinked();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (!open) {
    return (
      <button className="btn btn-ghost mt-4 w-full" onClick={() => setOpen(true)}>
        <Link2 className="h-4 w-4" /> Vincular un workflow de n8n
      </button>
    );
  }

  const options = workflows?.workflows.filter((w) => !w.linked) ?? [];

  return (
    <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} onSubmit={submit} className="mt-4 space-y-3 overflow-hidden rounded-xl border border-white/10 p-4">
      <div>
        <label className="label">Nombre para el cliente</label>
        <input name="name" required minLength={2} className="input" placeholder="Turnos por WhatsApp" />
      </div>
      <div>
        <label className="label">Workflow</label>
        {workflows?.enabled ? (
          <select name="n8nWorkflowId" required className="input">
            {options.map((w) => (
              <option key={w.id} value={w.id}>{w.name}{w.active ? " (activo)" : ""}</option>
            ))}
          </select>
        ) : (
          <input name="n8nWorkflowId" required className="input font-mono" placeholder="ID del workflow en n8n" />
        )}
        {workflows && !workflows.enabled && <p className="mt-1 text-xs text-mist-500">Sin N8N_API_KEY no puedo listar los workflows: pegá el ID a mano.</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">Minutos ahorrados por ejecución</label>
          <input name="minutes" type="number" min={0} max={600} defaultValue={3} className="input" />
        </div>
        <div>
          <label className="label">Resultado (plural)</label>
          <input name="outcome" className="input" placeholder="turnos agendados" />
        </div>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="flex gap-2">
        <button className="btn btn-primary" disabled={saving}>{saving ? <Spinner /> : "Vincular"}</button>
        <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>Cancelar</button>
      </div>
    </motion.form>
  );
}
