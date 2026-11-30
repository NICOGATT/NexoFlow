"use client";

import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, BadgeDollarSign, CircleDollarSign, LifeBuoy, Users, Zap } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PageTitle } from "@/components/shell";
import { CountUp, LiveDot, StatusPill } from "@/components/ui";
import { api } from "@/lib/api";
import { money, STATUS_LABEL, timeAgo } from "@/lib/format";
import { useEvents, type PortalEvent } from "@/lib/use-events";

interface Overview {
  mrr: number;
  collected30d: number;
  byStatus: Record<string, number>;
  openTickets: number;
  recentPayments: { id: string; organization: { id: string; name: string }; kind: string; total: number; currency: string; status: string; at: string }[];
  failingToday: { automationId: string; automationName: string; organization: { id: string; name: string }; errors: number; runs: number }[];
}

type Activity = { id: number; at: number; text: string; tone: "ok" | "bad" | "info"; orgId?: string };

let seq = 0;

/** Traduce un evento del bus a una línea de actividad para el equipo. */
function describe(e: PortalEvent, names: Map<string, string>): Activity | null {
  const org = names.get(String(e.data.orgId)) ?? "Un cliente";
  const base = { id: ++seq, at: Date.now(), orgId: String(e.data.orgId) };
  switch (e.type) {
    case "execution.created":
      return e.data.status === "SUCCESS"
        ? { ...base, tone: "ok", text: `${org} · ${e.data.automationName}` }
        : { ...base, tone: "bad", text: `${org} · falló ${e.data.automationName}` };
    case "payment.succeeded":
      return { ...base, tone: "ok", text: `${org} pagó ${money(Number(e.data.total), String(e.data.currency))}` };
    case "payment.failed":
      return { ...base, tone: "bad", text: `${org}: cobro rechazado` };
    case "account.status_changed":
      return { ...base, tone: "info", text: `${org} pasó a ${STATUS_LABEL[String(e.data.to)] ?? e.data.to}` };
    case "ticket.updated":
      return { ...base, tone: "info", text: `${org}: novedad en un ticket` };
    default:
      return null;
  }
}

export default function AdminHome() {
  const [data, setData] = useState<Overview | null>(null);
  const [names, setNames] = useState(new Map<string, string>());
  const [feed, setFeed] = useState<Activity[]>([]);
  const [execs, setExecs] = useState(0);

  const load = useCallback(() => {
    api<Overview>("/admin/overview").then(setData).catch(() => null);
    api<{ id: string; name: string }[]>("/admin/organizations")
      .then((rows) => setNames(new Map(rows.map((r) => [r.id, r.name]))))
      .catch(() => null);
  }, []);

  useEffect(load, [load]);

  const live = useEvents((e) => {
    const line = describe(e, names);
    if (line) setFeed((f) => [line, ...f].slice(0, 14));
    if (e.type === "execution.created") setExecs((n) => n + 1);
    if (e.type.startsWith("payment.") || e.type === "account.status_changed") load();
  });

  const active = (data?.byStatus.ACTIVE ?? 0) + (data?.byStatus.PAST_DUE ?? 0);

  return (
    <div>
      <PageTitle title="Resumen" subtitle="Cómo viene el negocio, en vivo." right={<LiveDot on={live} />} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={CircleDollarSign} label="MRR" value={data ? data.mrr / 100 : 0} prefix="US$ " accent />
        <Kpi icon={BadgeDollarSign} label="Cobrado (30 días)" value={data ? data.collected30d / 100 : 0} prefix="US$ " />
        <Kpi icon={Users} label="Clientes activos" value={active} />
        <Kpi icon={LifeBuoy} label="Tickets abiertos" value={data?.openTickets ?? 0} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section className="card flex max-h-[420px] flex-col p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Actividad</h2>
            <span className="inline-flex items-center gap-1.5 text-xs text-mist-400">
              <Zap className="h-3.5 w-3.5 text-cyan-300" /> {execs} ejecuciones desde que abriste
            </span>
          </div>
          <ul className="mt-3 flex-1 space-y-1 overflow-y-auto">
            <AnimatePresence initial={false} mode="popLayout">
              {feed.map((a) => (
                <motion.li
                  key={a.id}
                  layout
                  initial={{ opacity: 0, y: -10, backgroundColor: "rgb(34 211 238 / .15)" }}
                  animate={{ opacity: 1, y: 0, backgroundColor: "rgb(34 211 238 / 0)" }}
                  transition={{ duration: 0.7 }}
                  className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm"
                >
                  <span className={`h-2 w-2 shrink-0 rounded-full ${a.tone === "ok" ? "bg-ok" : a.tone === "bad" ? "bg-bad" : "bg-sky-400"}`} />
                  <span className="flex-1 truncate">{a.text}</span>
                  <span className="text-xs text-mist-500">{timeAgo(a.at)}</span>
                </motion.li>
              ))}
            </AnimatePresence>
            {!feed.length && <li className="py-10 text-center text-sm text-mist-400">Esperando actividad…</li>}
          </ul>
        </section>

        <div className="space-y-4">
          <section className="card p-5">
            <h2 className="font-semibold">Cuentas por estado</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {data && Object.keys(data.byStatus).length ? (
                Object.entries(data.byStatus).map(([s, n]) => <StatusPill key={s} status={s} label={`${STATUS_LABEL[s]} · ${n}`} />)
              ) : (
                <span className="text-sm text-mist-400">Sin clientes todavía.</span>
              )}
            </div>
          </section>

          <section className="card p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 text-warn" /> Con errores hoy
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              {data?.failingToday.length ? (
                data.failingToday.map((f) => (
                  <li key={f.automationId} className="flex justify-between gap-3">
                    <Link href={`/admin/clientes/${f.organization.id}`} className="truncate hover:text-cyan-300">
                      {f.organization.name} · {f.automationName}
                    </Link>
                    <span className="shrink-0 text-bad">{f.errors}/{f.runs}</span>
                  </li>
                ))
              ) : (
                <li className="text-mist-400">Todo en orden.</li>
              )}
            </ul>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">Últimos cobros</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {data?.recentPayments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3">
                  <Link href={`/admin/clientes/${p.organization.id}`} className="truncate hover:text-cyan-300">
                    {p.organization.name}
                  </Link>
                  <span className={`shrink-0 tabular-nums ${p.status === "PAID" ? "" : "text-bad"}`}>{money(p.total, p.currency)}</span>
                </li>
              ))}
              {data && !data.recentPayments.length && <li className="text-mist-400">Todavía no hay cobros.</li>}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, prefix = "", accent }: { icon: typeof Users; label: string; value: number; prefix?: string; accent?: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-2xl p-5 ${accent ? "border border-cyan-400/40 bg-gradient-to-br from-cyan-400/15 to-ink-900" : "card"}`}
    >
      <p className="flex items-center gap-2 text-sm text-mist-200">
        <Icon className="h-4 w-4 text-mist-400" />
        {label}
      </p>
      <p className="mt-3 font-display text-3xl font-bold tabular-nums">
        {prefix}
        <CountUp value={value} />
      </p>
    </motion.div>
  );
}
