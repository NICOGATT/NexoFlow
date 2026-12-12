"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { ErrorNote, Spinner } from "@/components/ui";
import { api, type Plan } from "@/lib/api";
import { money } from "@/lib/format";

export function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [slug, setSlug] = useState(params.get("plan") ?? "crecimiento");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api<Plan[]>("/plans").then(setPlans).catch(() => setPlans([]));
  }, []);

  const plan = plans.find((p) => p.slug === slug) ?? plans[0];
  const trialDays = plan?.trialDays ?? 0;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    try {
      await api("/auth/register", {
        method: "POST",
        json: {
          name: f.get("name"),
          businessName: f.get("businessName"),
          email: f.get("email"),
          password: f.get("password"),
          planSlug: plan?.slug,
        },
      });
      // Con prueba gratis va directo a conectar su WhatsApp; sin prueba, al pago.
      router.push(trialDays > 0 ? "/app/whatsapp" : "/plan");
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  const aside = plan && (
    <div className="space-y-3">
      <p className="eyebrow">Tu plan</p>
      <div className="flex gap-2">
        {plans.map((p) => (
          <button
            key={p.slug}
            type="button"
            onClick={() => setSlug(p.slug)}
            className={`relative rounded-full px-4 py-1.5 text-sm transition-colors ${p.slug === plan.slug ? "text-ink-950" : "text-mist-200 hover:text-white"}`}
          >
            {p.slug === plan.slug && (
              <motion.span layoutId="plan-pill" className="absolute inset-0 rounded-full bg-cyan-400" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
            )}
            <span className="relative">{p.name}</span>
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={plan.slug}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.25 }}
          className="card p-6"
        >
          <h2 className="font-display text-2xl font-bold">{plan.name}</h2>
          <p className="mt-1 text-sm text-mist-200">{plan.tagline}</p>
          <ul className="mt-5 space-y-2 text-sm">
            {plan.features.map((f) => (
              <li key={f} className="flex gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
                {f}
              </li>
            ))}
          </ul>
          <dl className="mt-6 space-y-2 border-t border-white/5 pt-5 text-sm">
            {plan.setupAmount > 0 && (
              <div className="flex justify-between">
                <dt className="text-mist-200">Alta (una sola vez)</dt>
                <dd>{money(plan.setupAmount, plan.currency)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-mist-200">Primer mes</dt>
              <dd>{money(plan.monthlyAmount, plan.currency)}</dd>
            </div>
            <div className="flex justify-between border-t border-white/5 pt-3 text-base font-semibold">
              <dt>Hoy pagás</dt>
              <dd className="text-cyan-300">{money(trialDays > 0 ? 0 : plan.setupAmount + plan.monthlyAmount, plan.currency)}</dd>
            </div>
            <p className="text-xs text-mist-400">
              {trialDays > 0
                ? `Probás gratis ${trialDays} días, sin tarjeta. Si te sirve, activás el plan{plan.setupAmount > 0 ? ": alta y primer mes juntos" : ""}, después ${money(plan.monthlyAmount, plan.currency)} por mes.`
                : `Después, ${money(plan.monthlyAmount, plan.currency)} por mes. Cancelás cuando quieras.`}
            </p>
          </dl>
        </motion.div>
      </AnimatePresence>
    </div>
  );

  return (
    <AuthShell
      title={trialDays > 0 ? `Probá gratis ${trialDays} días` : "Creá tu cuenta"}
      subtitle={trialDays > 0 ? "Creá tu cuenta, conectá tu WhatsApp y mirá al asistente trabajar. Sin tarjeta." : "Un minuto y pasás al pago."}
      aside={aside}
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="name">Tu nombre</label>
            <input id="name" name="name" required minLength={2} autoComplete="name" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="businessName">Tu negocio</label>
            <input id="businessName" name="businessName" required minLength={2} autoComplete="organization" className="input" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="password">Contraseña</label>
          <input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" className="input" />
          <p className="mt-1 text-xs text-mist-400">Mínimo 10 caracteres.</p>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <button className="btn btn-primary w-full py-3" disabled={loading || !plan}>
          {loading ? <Spinner /> : trialDays > 0 ? "Empezar la prueba gratis" : "Continuar al pago"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-mist-400">
        ¿Ya tenés cuenta?{" "}
        <Link href="/login" className="text-cyan-300 hover:underline">
          Entrá
        </Link>
      </p>
    </AuthShell>
  );
}
