"use client";

import { motion } from "motion/react";
import { Lock, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { ErrorNote, Spinner } from "@/components/ui";
import { api, homeFor, trialActive, type Me } from "@/lib/api";
import { date, money, STATUS_LABEL } from "@/lib/format";

/** Checkout: resume el cobro (alta + primer mes) y manda a Stripe. */
export default function PlanPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [config, setConfig] = useState<{ stripeEnabled: boolean; demoMode: boolean } | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api<Me>("/auth/me")
      .then((m) => {
        if (m.role === "ADMIN") return router.replace("/admin");
        setMe(m);
      })
      .catch(() => router.replace("/login?next=/plan"));
    api<{ stripeEnabled: boolean; demoMode: boolean }>("/billing/config").then(setConfig).catch(() => null);
  }, [router]);

  const org = me?.organization;
  const status = org?.status;
  const alreadyActive = status === "ACTIVE" || status === "PAST_DUE";

  async function pay() {
    setLoading(true);
    setError(null);
    try {
      if (config?.stripeEnabled) {
        const { url } = await api<{ url: string }>("/billing/checkout", { method: "POST" });
        window.location.assign(url);
      } else {
        await api("/billing/demo-pay", { method: "POST" });
        router.push("/bienvenida");
      }
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  if (!org) {
    return (
      <AuthShell title="Tu plan">
        <div className="space-y-3">
          <div className="skeleton h-6" />
          <div className="skeleton h-6 w-2/3" />
          <div className="skeleton h-12" />
        </div>
      </AuthShell>
    );
  }

  const total = org.plan.setupAmount + org.plan.monthlyAmount;
  const inTrial = trialActive(me);
  // Terminó la prueba gratis y todavía no pagó.
  const trialOver = !inTrial && !!org.trialEndsAt && (status === "TRIALING" || status === "PENDING_PAYMENT");

  return (
    <AuthShell
      title={alreadyActive ? "Tu plan ya está activo" : inTrial ? "Activá tu plan" : trialOver ? "Terminó tu prueba gratis" : "Último paso: activá tu cuenta"}
      subtitle={
        inTrial
          ? `Tu prueba gratis sigue hasta el ${date(org.trialEndsAt!)}. Si activás ahora, no se corta nada.`
          : trialOver
            ? `Para que el asistente de ${org.name} siga atendiendo, activá el plan ${org.plan.name}.`
            : status === "SUSPENDED"
          ? "Tu cuenta está suspendida por falta de pago. Regularizalo desde Facturación y se reactiva sola."
          : `Plan ${org.plan.name} para ${org.name}.`
      }
    >
      {alreadyActive ? (
        <button className="btn btn-primary w-full py-3" onClick={() => router.push(homeFor(me!))}>
          Ir a mi panel
        </button>
      ) : (
        <>
          {inTrial && (
            <button className="btn btn-ghost mb-6 w-full" onClick={() => router.push("/app")}>
              Seguir con la prueba
            </button>
          )}
          <dl className="space-y-3 text-sm">
            {org.plan.setupAmount > 0 && <Row label="Alta e implementación" hint="Se paga una sola vez" value={money(org.plan.setupAmount, org.plan.currency)} />}
            <Row label={`Abono ${org.plan.name}`} hint="Primer mes" value={money(org.plan.monthlyAmount, org.plan.currency)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.3 }}
              className="flex items-baseline justify-between rounded-xl border border-cyan-400/30 bg-cyan-400/8 px-4 py-3"
            >
              <dt className="font-semibold">Total hoy</dt>
              <dd className="font-display text-2xl font-bold text-cyan-300">{money(total, org.plan.currency)}</dd>
            </motion.div>
            <p className="text-xs text-mist-400">
              Desde el mes que viene se cobran {money(org.plan.monthlyAmount, org.plan.currency)} automáticamente. Podés cancelar
              cuando quieras desde Facturación.
            </p>
          </dl>

          <label className="mt-6 flex cursor-pointer items-start gap-3 text-sm text-mist-200">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 h-4 w-4 accent-cyan-400" />
            Acepto los términos del servicio y el cobro mensual recurrente.
          </label>

          {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}

          <button className="btn btn-primary mt-6 w-full py-3.5 text-base" disabled={!accepted || loading || !config || status === "SUSPENDED"} onClick={pay}>
            {loading ? <Spinner /> : config?.stripeEnabled ? <><Lock className="h-4 w-4" /> Pagar {money(total, org.plan.currency)}</> : "Simular pago (modo demo)"}
          </button>

          <p className="mt-4 flex items-center justify-center gap-2 text-xs text-mist-400">
            <ShieldCheck className="h-4 w-4" />
            {config?.stripeEnabled ? "Pago seguro con Stripe. No guardamos los datos de tu tarjeta." : "Stripe no está configurado: el pago se simula para probar el flujo."}
          </p>
          {status && status !== "PENDING_PAYMENT" && status !== "TRIALING" && <p className="mt-2 text-center text-xs text-mist-500">Estado: {STATUS_LABEL[status]}</p>}
        </>
      )}
    </AuthShell>
  );
}

function Row({ label, hint, value }: { label: string; hint: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between">
      <dt>
        {label}
        <span className="block text-xs text-mist-400">{hint}</span>
      </dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
