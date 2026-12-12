"use client";

import { motion } from "motion/react";
import { Check, Eye, EyeOff } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { PageTitle } from "@/components/shell";
import { ErrorNote, Spinner, Switch } from "@/components/ui";
import { api } from "@/lib/api";
import { money } from "@/lib/format";

interface AdminPlan {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  features: string[];
  setupAmount: number;
  monthlyAmount: number;
  currency: string;
  automationLimit: number;
  isPublic: boolean;
  customers: number;
  stripeLinked: boolean;
}

interface PlansResponse {
  stripe: boolean;
  plans: AdminPlan[];
}

export default function PlansPage() {
  const [data, setData] = useState<PlansResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api<PlansResponse>("/admin/plans").then(
        (d) => {
          setData(d);
          setError(null);
        },
        (err: Error) => setError(err.message),
      ),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <PageTitle title="Planes" subtitle="Precios y textos de lo que se ofrece en la landing y el alta" />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {data && !data.stripe && (
        <div className="mb-4 rounded-xl border border-white/10 p-4 text-sm text-mist-300">
          Stripe no está configurado en la API: los cambios de precio se guardan en el portal, pero todavía no cobran nada.
        </div>
      )}
      {!data && !error && <div className="skeleton h-64" />}
      <div className="grid gap-5 lg:grid-cols-2">
        {data?.plans.map((p, i) => (
          <motion.div key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <PlanCard plan={p} stripe={data.stripe} onSaved={load} />
          </motion.div>
        ))}
      </div>
    </div>
  );
}

const toCents = (v: string) => Math.round(Number(v.replace(",", ".")) * 100);
const toInput = (cents: number) => String(cents / 100);

function PlanCard({ plan, stripe, onSaved }: { plan: AdminPlan; stripe: boolean; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(plan.name);
  const [tagline, setTagline] = useState(plan.tagline ?? "");
  const [features, setFeatures] = useState(plan.features.join("\n"));
  const [setup, setSetup] = useState(toInput(plan.setupAmount));
  const [monthly, setMonthly] = useState(toInput(plan.monthlyAmount));
  const [limit, setLimit] = useState(String(plan.automationLimit));
  const [isPublic, setIsPublic] = useState(plan.isPublic);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const setupCents = toCents(setup);
  const monthlyCents = toCents(monthly);
  const priceChanged = setupCents !== plan.setupAmount || monthlyCents !== plan.monthlyAmount;
  const featureList = features.split("\n").map((f) => f.trim()).filter(Boolean);
  const dirty =
    priceChanged ||
    name.trim() !== plan.name ||
    tagline.trim() !== (plan.tagline ?? "") ||
    featureList.join("\n") !== plan.features.join("\n") ||
    Number(limit) !== plan.automationLimit ||
    isPublic !== plan.isPublic;
  const validPrices = Number.isFinite(setupCents) && setupCents >= 0 && Number.isFinite(monthlyCents) && monthlyCents >= 50;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (priceChanged && plan.customers > 0 && !window.confirm(`${plan.customers} cliente(s) ya están en este plan y seguirán pagando el precio anterior. El nuevo precio vale para las altas nuevas. ¿Guardar?`)) return;
    setSaving(true);
    setError(null);
    setDone(null);
    try {
      const res = await api<{ repriced: boolean }>(`/admin/plans/${plan.id}`, {
        method: "PATCH",
        json: {
          name: name.trim(),
          tagline: tagline.trim() || null,
          features: featureList,
          setupAmount: setupCents,
          monthlyAmount: monthlyCents,
          automationLimit: Number(limit),
          isPublic,
        },
      });
      await onSaved();
      setDone(res.repriced ? "Guardado. Precio nuevo creado en Stripe." : "Guardado.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="card space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg font-semibold">{plan.name}</p>
          <p className="font-mono text-xs text-mist-500">{plan.slug} · {plan.customers} {plan.customers === 1 ? "cliente" : "clientes"}</p>
        </div>
        <div className="flex items-center gap-2 text-xs text-mist-400">
          {isPublic ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          {isPublic ? "Visible" : "Oculto"}
          <Switch checked={isPublic} onChange={() => setIsPublic(!isPublic)} label={isPublic ? "Ocultar plan" : "Mostrar plan"} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor={`setup-${plan.id}`}>Alta (único, {plan.currency.toUpperCase()})</label>
          <input id={`setup-${plan.id}`} className="input" inputMode="decimal" value={setup} onChange={(e) => setSetup(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor={`monthly-${plan.id}`}>Abono mensual ({plan.currency.toUpperCase()})</label>
          <input id={`monthly-${plan.id}`} className="input" inputMode="decimal" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
        </div>
      </div>
      {validPrices && priceChanged && (
        <p className="text-xs text-mist-400">
          Pasa de {money(plan.setupAmount, plan.currency)} + {money(plan.monthlyAmount, plan.currency)}/mes a {money(setupCents, plan.currency)} + {money(monthlyCents, plan.currency)}/mes.
          {stripe && plan.stripeLinked ? " Se crea el precio nuevo en Stripe." : ""}
        </p>
      )}
      {stripe && !plan.stripeLinked && (
        <p className="text-xs text-warn">Este plan no tiene precios en Stripe todavía: el cobro no funciona hasta que corras <code>npm run stripe:setup</code>.</p>
      )}

      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <div>
          <label className="label" htmlFor={`name-${plan.id}`}>Nombre</label>
          <input id={`name-${plan.id}`} className="input" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={60} required />
        </div>
        <div>
          <label className="label" htmlFor={`limit-${plan.id}`}>Automatizaciones</label>
          <input id={`limit-${plan.id}`} className="input" type="number" min={1} max={1000} value={limit} onChange={(e) => setLimit(e.target.value)} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor={`tag-${plan.id}`}>Frase corta</label>
        <input id={`tag-${plan.id}`} className="input" value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={160} />
      </div>
      <div>
        <label className="label" htmlFor={`feat-${plan.id}`}>Qué incluye (uno por línea)</label>
        <textarea id={`feat-${plan.id}`} className="input resize-y" rows={5} value={features} onChange={(e) => setFeatures(e.target.value)} />
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="flex items-center gap-3">
        <button className="btn btn-primary py-1.5 text-sm" disabled={saving || !dirty || !validPrices}>
          {saving ? <Spinner className="h-4 w-4" /> : "Guardar cambios"}
        </button>
        {done && !dirty && (
          <span className="inline-flex items-center gap-1 text-sm text-ok"><Check className="h-4 w-4" /> {done}</span>
        )}
      </div>
    </form>
  );
}
