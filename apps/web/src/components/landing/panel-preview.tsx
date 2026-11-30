"use client";

import { AnimatePresence, motion, useScroll, useTransform } from "motion/react";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { AreaChart, CountUp, LiveDot, Reveal } from "@/components/ui";

const SAMPLE = [
  { name: "Turnos por WhatsApp", outcome: "Turno agendado", min: 6 },
  { name: "Recordatorios 24 h", outcome: "Recordatorio enviado", min: 2 },
  { name: "Pedido de reseñas", outcome: "Reseña pedida", min: 3 },
];

/** Un panel de muestra que se inclina al hacer scroll y se mueve solo. */
export function PanelPreview() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "center center"] });
  const rotate = useTransform(scrollYProgress, [0, 1], [18, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.9, 1]);

  const [feed, setFeed] = useState(() => SAMPLE.map((s, i) => ({ ...s, id: i })));
  const [hours, setHours] = useState(76.2);
  const [today, setToday] = useState(41);

  useEffect(() => {
    let id = 100;
    const t = setInterval(() => {
      const s = SAMPLE[Math.floor(Math.random() * SAMPLE.length)];
      setFeed((f) => [{ ...s, id: id++ }, ...f].slice(0, 5));
      setHours((h) => Math.round((h + s.min / 60) * 10) / 10);
      setToday((n) => n + 1);
    }, 2600);
    return () => clearInterval(t);
  }, []);

  const points = Array.from({ length: 30 }, (_, i) => ({ label: String(i), value: 28 + Math.round(Math.sin(i / 3) * 6 + i * 0.9) }));

  return (
    <section className="relative mx-auto max-w-6xl px-5 py-24">
      <Reveal className="text-center">
        <p className="eyebrow">Tu panel</p>
        <h2 className="mx-auto mt-3 max-w-2xl font-display text-3xl font-bold tracking-tight sm:text-4xl">
          No te contamos lo que hacen tus automatizaciones. Las ves trabajar.
        </h2>
      </Reveal>

      <div ref={ref} className="mt-14 [perspective:1600px]">
        <motion.div style={{ rotateX: rotate, scale }} className="glass origin-top rounded-3xl p-4 shadow-[0_60px_160px_-40px_rgb(34_211_238/0.4)] sm:p-6">
          <div className="flex items-center justify-between">
            <p className="font-display font-semibold">Hola, Estética Aurora 👋</p>
            <LiveDot on />
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Kpi label="Horas ahorradas (30 días)" value={hours} digits={1} />
            <Kpi label="Tareas hechas hoy" value={today} />
            <Kpi label="Tasa de éxito" value={99.7} digits={1} suffix="%" />
          </div>
          <div className="mt-4 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
            <div className="card h-56 p-4">
              <p className="text-xs text-mist-400">Ejecuciones por día</p>
              <div className="mt-2 h-40">
                <AreaChart points={points} height={160} />
              </div>
            </div>
            <div className="card h-56 overflow-hidden p-4">
              <p className="text-xs text-mist-400">Actividad en vivo</p>
              <ul className="mt-2 space-y-2">
                <AnimatePresence initial={false} mode="popLayout">
                  {feed.map((f) => (
                    <motion.li
                      key={f.id}
                      layout
                      initial={{ opacity: 0, x: -20, backgroundColor: "rgb(34 211 238 / .18)" }}
                      animate={{ opacity: 1, x: 0, backgroundColor: "rgb(34 211 238 / 0)" }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.6 }}
                      className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm"
                    >
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ok/15 text-ok">
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                      <span className="truncate">{f.outcome}</span>
                      <span className="ml-auto shrink-0 text-xs text-mist-500">+{f.min} min</span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function Kpi({ label, value, digits = 0, suffix = "" }: { label: string; value: number; digits?: number; suffix?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-mist-400">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold tabular-nums">
        <CountUp value={value} digits={digits} duration={0.8} />
        {suffix}
      </p>
    </div>
  );
}
