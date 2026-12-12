import { Check } from "lucide-react";
import Link from "next/link";
import type { Plan } from "@/lib/api";
import { money } from "@/lib/format";
import { Reveal } from "@/components/ui";
import { apiUrl } from "@/lib/api-url";

const API_URL = apiUrl();

async function getPlans(): Promise<Plan[]> {
  try {
    const res = await fetch(`${API_URL}/plans`, { signal: AbortSignal.timeout(4000) });
    return res.ok ? res.json() : [];
  } catch {
    return [];
  }
}

export async function Plans() {
  const plans = await getPlans();
  if (!plans.length) {
    return <p className="card mt-10 p-6 text-center text-mist-200">Los planes no están disponibles en este momento. Escribinos y te pasamos la propuesta.</p>;
  }
  return (
    <div className="mt-12 grid gap-5 md:grid-cols-3">
      {plans.map((p, i) => {
        const featured = i === 1;
        return (
          <Reveal key={p.slug} delay={i * 0.08}>
            <article
              className={`relative flex h-full flex-col rounded-3xl p-7 ${
                featured ? "border border-cyan-400/50 bg-gradient-to-b from-cyan-400/12 to-ink-900 shadow-[0_30px_80px_-30px_rgb(34_211_238/0.5)]" : "card"
              }`}
            >
              {featured && (
                <span className="absolute -top-3 left-7 rounded-full bg-cyan-400 px-3 py-1 text-xs font-bold text-ink-950">El más elegido</span>
              )}
              <h3 className="font-display text-xl font-bold">{p.name}</h3>
              <p className="mt-1 min-h-10 text-sm text-mist-200">{p.tagline}</p>
              <p className="mt-6 flex items-baseline gap-1">
                <span className="font-display text-4xl font-extrabold">{money(p.monthlyAmount, p.currency)}</span>
                <span className="text-mist-400">/mes</span>
              </p>
              <p className="mt-1 text-sm text-mist-400">
                {p.setupAmount > 0 ? `+ ${money(p.setupAmount, p.currency)} de alta, una sola vez` : "Sin costo de alta"}
              </p>
              <ul className="mt-6 flex-1 space-y-2.5 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
                    {f}
                  </li>
                ))}
              </ul>
              <Link href={`/registro?plan=${p.slug}`} className={`btn mt-8 w-full ${featured ? "btn-primary" : "btn-ghost"}`}>
                {p.trialDays > 0 ? `Probar gratis ${p.trialDays} días` : `Empezar con ${p.name}`}
              </Link>
            </article>
          </Reveal>
        );
      })}
    </div>
  );
}

export function PlansSkeleton() {
  return (
    <div className="mt-12 grid gap-5 md:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="skeleton h-[440px]" />
      ))}
    </div>
  );
}
