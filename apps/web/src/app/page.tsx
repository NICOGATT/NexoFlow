import Link from "next/link";
import { Suspense } from "react";
import { Hero } from "@/components/landing/hero";
import { SavingsCalculator } from "@/components/landing/calculator";
import { PanelPreview } from "@/components/landing/panel-preview";
import { Plans, PlansSkeleton } from "@/components/landing/plans";
import { Logo, Reveal } from "@/components/ui";

const STEPS = [
  { n: "01", title: "Elegís tu plan", body: "Pagás el alta y el primer mes en un solo paso. Tu cuenta queda activa al instante." },
  { n: "02", title: "Construimos tus agentes", body: "En 7 a 10 días conectamos tu WhatsApp, tu agenda y tus planillas, y los entrenamos con tu forma de atender." },
  { n: "03", title: "Los ves trabajar", body: "Cada turno, respuesta y recordatorio aparece en tu panel en el momento en que pasa." },
];

export default function Home() {
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/5 bg-ink-950/70 backdrop-blur-xl">
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" aria-label="NexoFlow">
            <Logo />
          </Link>
          <div className="flex items-center gap-2 text-sm">
            <Link href="#como-funciona" className="hidden px-3 py-2 text-mist-200 hover:text-white sm:inline">
              Cómo funciona
            </Link>
            <Link href="#planes" className="hidden px-3 py-2 text-mist-200 hover:text-white sm:inline">
              Planes
            </Link>
            <Link href="/login" className="btn btn-ghost py-2">
              Entrar
            </Link>
          </div>
        </nav>
      </header>

      <main className="flex-1">
        <Hero />

        <section id="como-funciona" className="mx-auto max-w-6xl px-5 py-24">
          <Reveal>
            <p className="eyebrow">Cómo funciona</p>
            <h2 className="mt-3 max-w-xl font-display text-3xl font-bold tracking-tight sm:text-4xl">De la firma a tu primer turno automático, en días.</h2>
          </Reveal>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <Reveal key={s.n} delay={i * 0.1} className="card group relative overflow-hidden p-7">
                <span className="font-mono text-sm text-cyan-300">{s.n}</span>
                <h3 className="mt-4 font-display text-xl font-semibold">{s.title}</h3>
                <p className="mt-2 leading-relaxed text-mist-200">{s.body}</p>
                <span className="absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-gradient-to-r from-cyan-400 to-transparent transition-transform duration-500 group-hover:scale-x-100" />
              </Reveal>
            ))}
          </div>
        </section>

        <PanelPreview />
        <SavingsCalculator />

        <section id="planes" className="mx-auto max-w-6xl px-5 py-24">
          <Reveal className="text-center">
            <p className="eyebrow">Planes</p>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">Un alta para construirlo. Un abono para que siga funcionando.</h2>
            <p className="mx-auto mt-4 max-w-2xl text-mist-200">
              El alta cubre el diseño y la puesta en marcha. El abono mensual incluye el servidor, el monitoreo, los ajustes y el soporte.
            </p>
          </Reveal>
          <Suspense fallback={<PlansSkeleton />}>
            <Plans />
          </Suspense>
        </section>
      </main>

      <footer className="border-t border-white/5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-10 text-sm text-mist-400 sm:flex-row">
          <Logo />
          <p>Agencia de automatización con IA</p>
        </div>
      </footer>
    </>
  );
}
