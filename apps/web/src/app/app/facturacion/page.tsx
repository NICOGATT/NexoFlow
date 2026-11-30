"use client";

import { motion } from "motion/react";
import { ExternalLink, Receipt } from "lucide-react";
import { useEffect, useState } from "react";
import { PageTitle } from "@/components/shell";
import { ErrorNote, Spinner, StatusPill } from "@/components/ui";
import { api, type Payment } from "@/lib/api";
import { date, money } from "@/lib/format";
import { useMe } from "@/lib/me-context";

interface Org {
  status: string;
  pastDueSince: string | null;
  plan: { name: string; setupAmount: number; monthlyAmount: number; currency: string; automationLimit: number };
  subscription: { status: string; currentPeriodEnd: string; cancelAtPeriodEnd: boolean } | null;
}

const KIND: Record<Payment["kind"], string> = {
  SETUP_PLUS_FIRST_MONTH: "Alta + primer mes",
  MONTHLY: "Abono mensual",
  ADJUSTMENT: "Ajuste",
};

export default function BillingPage() {
  const me = useMe();
  const [org, setOrg] = useState<Org | null>(null);
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    api<Org>("/me/organization").then(setOrg).catch(() => null);
    api<Payment[]>("/billing/payments").then(setPayments).catch(() => setPayments([]));
  }, []);

  async function openPortal() {
    setOpening(true);
    setError(null);
    try {
      const { url } = await api<{ url: string }>("/billing/portal", { method: "POST" });
      window.location.assign(url);
    } catch (err) {
      setError((err as Error).message);
      setOpening(false);
    }
  }

  const isOwner = me?.role === "CLIENT_OWNER";

  return (
    <div>
      <PageTitle title="Facturación" subtitle="Tu plan, tus cobros y tus facturas." />

      {org?.status === "PAST_DUE" && (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-4 rounded-xl border border-warn/30 bg-warn/10 p-4 text-sm text-warn">
          No pudimos cobrar el último abono. Actualizá tu tarjeta para que tus automatizaciones sigan funcionando.
        </motion.div>
      )}

      <div className="grid gap-4 md:grid-cols-[1fr_1.3fr]">
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card p-6">
          {org ? (
            <>
              <div className="flex items-center justify-between">
                <p className="text-sm text-mist-400">Plan actual</p>
                <StatusPill status={org.status} />
              </div>
              <p className="mt-2 font-display text-3xl font-bold">{org.plan.name}</p>
              <p className="mt-1 text-mist-200">
                {money(org.plan.monthlyAmount, org.plan.currency)} por mes · hasta {org.plan.automationLimit} automatizaciones
              </p>
              {org.subscription && (
                <p className="mt-5 rounded-lg bg-ink-950/50 px-4 py-3 text-sm">
                  {org.subscription.cancelAtPeriodEnd ? "Se cancela el " : "Próximo cobro: "}
                  <b>{date(org.subscription.currentPeriodEnd)}</b>
                </p>
              )}
              {isOwner && (
                <button className="btn btn-ghost mt-5 w-full" onClick={openPortal} disabled={opening}>
                  {opening ? <Spinner /> : <><ExternalLink className="h-4 w-4" /> Cambiar tarjeta o ver facturas</>}
                </button>
              )}
              {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
            </>
          ) : (
            <div className="space-y-3"><div className="skeleton h-6 w-24" /><div className="skeleton h-9 w-40" /><div className="skeleton h-12" /></div>
          )}
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="card p-6">
          <h2 className="font-semibold">Historial de pagos</h2>
          {!payments ? (
            <div className="mt-4 space-y-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12" />)}</div>
          ) : payments.length === 0 ? (
            <p className="mt-6 text-sm text-mist-400">Todavía no hay pagos.</p>
          ) : (
            <ul className="mt-4 divide-y divide-white/5">
              {payments.map((p, i) => (
                <motion.li key={p.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.05 }} className="flex items-center gap-4 py-3">
                  <Receipt className="h-5 w-5 shrink-0 text-mist-400" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{KIND[p.kind]}</p>
                    <p className="text-xs text-mist-400">
                      {date(p.paidAt ?? p.createdAt)}
                      {p.setupAmount > 0 && ` · alta ${money(p.setupAmount, p.currency)} + abono ${money(p.subscriptionAmount, p.currency)}`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold tabular-nums">{money(p.total, p.currency)}</p>
                    <StatusPill status={p.status} label={p.status === "PAID" ? "Pagado" : p.status === "FAILED" ? "Rechazado" : "Reintegrado"} />
                  </div>
                  {p.invoiceUrl && (
                    <a href={p.invoiceUrl} target="_blank" rel="noreferrer" className="text-cyan-300 hover:text-white" aria-label="Ver factura">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </motion.li>
              ))}
            </ul>
          )}
        </motion.section>
      </div>
    </div>
  );
}
