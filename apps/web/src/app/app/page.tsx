"use client";

import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Check, Clock3, Hammer, Sparkles, Target, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PageTitle } from "@/components/shell";
import { AreaChart, CountUp, LiveDot, StatusPill } from "@/components/ui";
import { api, ApiError, type Dashboard, type Run } from "@/lib/api";
import { num, pct, timeAgo } from "@/lib/format";
import { useMe } from "@/lib/me-context";
import { useEvents } from "@/lib/use-events";

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.08 } } };
const rise = { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 200, damping: 22 } } };

export default function ClientDashboard() {
  const me = useMe();
  const router = useRouter();
  const [data, setData] = useState<Dashboard | null>(null);
  const [runs, setRuns] = useState<(Run & { fresh?: boolean })[]>([]);
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    try {
      const [d, r] = await Promise.all([api<Dashboard>("/me/dashboard"), api<Run[]>("/me/runs")]);
      setData(d);
      setRuns(r);
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) router.replace("/plan");
    }
  }, [router]);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => tick((n) => n + 1), 15_000); // refresca los "hace X min"
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  const live = useEvents((e) => {
    if (e.type === "execution.created") {
      const run = e.data as unknown as Run;
      const ok = run.status === "SUCCESS";
      setRuns((r) => [{ ...run, id: `${run.automationId}-${run.startedAt}`, fresh: true }, ...r].slice(0, 25));
      setData((d) => (d ? applyRun(d, run, ok) : d));
    } else if (e.type === "automation.updated" || e.type === "account.status_changed") {
      void load();
    }
  });

  if (!data) return <DashboardSkeleton />;

  const { totals } = data;
  const firstName = me?.name.split(" ")[0] ?? "";
  const hasActivity = totals.runs > 0;

  return (
    <motion.div variants={stagger} initial="hidden" animate="show">
      <PageTitle title={firstName ? `Hola, ${firstName}` : "Hola"} subtitle="Esto es lo que tus automatizaciones hicieron por vos." right={<LiveDot on={live} />} />

      <motion.div variants={stagger} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Clock3} label="Horas ahorradas" hint="últimos 30 días" value={totals.hoursSaved} digits={1} accent />
        <Kpi icon={Zap} label="Tareas hechas hoy" hint={`${num(totals.runs)} en 30 días`} value={totals.todayRuns} />
        {totals.outcomes[0] ? (
          <Kpi icon={Target} label={cap(totals.outcomes[0].label)} hint="últimos 30 días" value={totals.outcomes[0].count} />
        ) : (
          <Kpi icon={Target} label="Resultados" hint="últimos 30 días" value={totals.successes} />
        )}
        <Kpi icon={Check} label="Tasa de éxito" hint={`${num(totals.errors)} con error`} value={(totals.successRate ?? 0) * 100} digits={1} suffix="%" empty={totals.successRate === null} />
      </motion.div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <motion.section variants={rise} className="card p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">Ejecuciones por día</h2>
            <span className="text-xs text-mist-400">últimos 30 días</span>
          </div>
          <div className="mt-4 h-56">
            {hasActivity ? (
              <AreaChart points={data.series.map((s) => ({ label: s.date, value: s.runs }))} height={220} />
            ) : (
              <EmptyChart />
            )}
          </div>
        </motion.section>

        <motion.section variants={rise} className="card flex max-h-[340px] flex-col p-5">
          <h2 className="font-semibold">Actividad en vivo</h2>
          <ul className="mt-3 -mx-2 flex-1 space-y-1 overflow-y-auto pr-1">
            <AnimatePresence initial={false} mode="popLayout">
              {runs.map((r) => (
                <motion.li
                  key={r.id}
                  layout
                  initial={r.fresh ? { opacity: 0, x: -24, backgroundColor: "rgb(34 211 238 / .2)" } : false}
                  animate={{ opacity: 1, x: 0, backgroundColor: "rgb(34 211 238 / 0)" }}
                  transition={{ duration: 0.8 }}
                  className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm"
                >
                  <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${r.status === "SUCCESS" ? "bg-ok/15 text-ok" : "bg-bad/15 text-bad"}`}>
                    {r.status === "SUCCESS" ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <AlertTriangle className="h-3.5 w-3.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{r.status === "SUCCESS" ? cap(singular(r.outcomeLabel) ?? "Tarea completada") : "No se pudo completar"}</span>
                    <span className="block truncate text-xs text-mist-400">{r.automationName}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-mist-400">
                    {r.minutesSaved > 0 && <span className="block text-cyan-300">+{r.minutesSaved} min</span>}
                    {timeAgo(r.startedAt)}
                  </span>
                </motion.li>
              ))}
            </AnimatePresence>
            {!runs.length && <li className="px-2 py-6 text-center text-sm text-mist-400">Cuando tus automatizaciones empiecen a trabajar, vas a ver cada tarea acá.</li>}
          </ul>
        </motion.section>
      </div>

      <motion.section variants={rise} className="mt-4">
        <h2 className="mb-3 font-semibold">Tus automatizaciones</h2>
        {data.automations.length === 0 ? (
          <div className="card flex items-center gap-4 p-6">
            <Hammer className="h-8 w-8 shrink-0 text-cyan-300" />
            <div>
              <p className="font-semibold">Estamos construyendo tus automatizaciones</p>
              <p className="text-sm text-mist-200">Te avisamos acá mismo cuando se enciendan. Si querés contarnos algo más de tu negocio, abrí un ticket en Soporte.</p>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.automations.map((a) => (
              <motion.article key={a.id} layout whileHover={{ y: -3 }} className="card group relative overflow-hidden p-5">
                <div className="absolute -top-10 -right-10 h-28 w-28 rounded-full bg-cyan-400/10 blur-2xl transition-opacity group-hover:opacity-100" />
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-semibold">{a.name}</h3>
                  <StatusPill status={a.status} />
                </div>
                {a.description && <p className="mt-1 text-sm text-mist-400">{a.description}</p>}
                <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
                  <Stat label="hoy" value={num(a.today)} />
                  <Stat label="30 días" value={num(a.runs30d)} />
                  <Stat label="éxito" value={pct(a.successRate)} />
                </dl>
                <p className="mt-4 text-xs text-mist-500">{a.lastRunAt ? `Última ejecución ${timeAgo(a.lastRunAt)}` : "Todavía sin ejecuciones"}</p>
              </motion.article>
            ))}
          </div>
        )}
      </motion.section>

      {totals.outcomes.length > 1 && (
        <motion.section variants={rise} className="card mt-4 flex flex-wrap items-center gap-x-8 gap-y-3 p-5">
          <Sparkles className="h-5 w-5 text-cyan-300" />
          {totals.outcomes.map((o) => (
            <p key={o.label} className="text-sm text-mist-200">
              <b className="font-display text-lg text-white">{num(o.count)}</b> {o.label}
            </p>
          ))}
        </motion.section>
      )}
    </motion.div>
  );
}

/** Suma una ejecución nueva a los totales sin volver a pedir todo. */
function applyRun(d: Dashboard, run: Run, ok: boolean): Dashboard {
  const series = [...d.series];
  const last = series.at(-1);
  if (last) series[series.length - 1] = { ...last, runs: last.runs + 1, successes: last.successes + (ok ? 1 : 0), errors: last.errors + (ok ? 0 : 1) };
  const outcomes = d.totals.outcomes.map((o) => (ok && o.label === run.outcomeLabel ? { ...o, count: o.count + 1 } : o));
  const runs = d.totals.runs + 1;
  const successes = d.totals.successes + (ok ? 1 : 0);
  return {
    ...d,
    series,
    totals: {
      ...d.totals,
      runs,
      successes,
      errors: d.totals.errors + (ok ? 0 : 1),
      todayRuns: d.totals.todayRuns + 1,
      hoursSaved: Math.round((d.totals.hoursSaved + run.minutesSaved / 60) * 10) / 10,
      successRate: successes / runs,
      outcomes,
    },
    automations: d.automations.map((a) =>
      a.id === run.automationId ? { ...a, today: a.today + 1, runs30d: a.runs30d + 1, lastRunAt: run.startedAt } : a,
    ),
  };
}

function Kpi({ icon: Icon, label, hint, value, digits = 0, suffix = "", accent, empty }: { icon: typeof Clock3; label: string; hint: string; value: number; digits?: number; suffix?: string; accent?: boolean; empty?: boolean }) {
  return (
    <motion.div
      variants={rise}
      className={`relative overflow-hidden rounded-2xl p-5 ${accent ? "border border-cyan-400/40 bg-gradient-to-br from-cyan-400/15 to-ink-900" : "card"}`}
    >
      <div className="flex items-center gap-2 text-sm text-mist-200">
        <Icon className={`h-4 w-4 ${accent ? "text-cyan-300" : "text-mist-400"}`} />
        {label}
      </div>
      <p className="mt-3 font-display text-4xl font-bold tracking-tight tabular-nums">
        {empty ? (
          "—"
        ) : (
          <>
            <CountUp value={value} digits={digits} duration={1.2} />
            {suffix}
          </>
        )}
      </p>
      <p className="mt-1 text-xs text-mist-400">{hint}</p>
    </motion.div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-ink-950/50 px-2 py-2">
      <dd className="font-display font-semibold tabular-nums">{value}</dd>
      <dt className="text-[11px] text-mist-500">{label}</dt>
    </div>
  );
}

function EmptyChart() {
  return (
    <div className="grid h-full place-items-center rounded-xl border border-dashed border-white/10 text-center text-sm text-mist-400">
      El gráfico se va a llenar con la actividad de tus automatizaciones.
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div>
      <div className="skeleton mb-8 h-9 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-32" />
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="skeleton h-72" />
        <div className="skeleton h-72" />
      </div>
    </div>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "turnos agendados" → "turno agendado", para una sola ejecución. */
function singular(label: string | null) {
  if (!label) return null;
  return label
    .split(" ")
    .map((w) => (w.endsWith("es") && w.length > 5 && !w.endsWith("ones") ? w.slice(0, -1) : w.endsWith("s") ? w.slice(0, -1) : w))
    .join(" ");
}
