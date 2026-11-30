"use client";

import { AnimatePresence, motion, useMotionTemplate, useMotionValue, useSpring } from "motion/react";
import { CalendarCheck, Check, MessageCircle, Sheet, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CountUp } from "@/components/ui";

type Step = { from: "client" | "bot" | "typing" | "booked"; text?: string };

const SCRIPT: Step[] = [
  { from: "client", text: "Hola! ¿Tienen turno mañana para limpieza facial?" },
  { from: "typing" },
  { from: "bot", text: "¡Hola Sofi! Mañana tengo 10:30 o 16:00 ✨ ¿Cuál te queda mejor?" },
  { from: "client", text: "16 hs porfa" },
  { from: "typing" },
  { from: "bot", text: "Listo, te agendé para mañana a las 16:00. Te recuerdo el día anterior 💆‍♀️" },
  { from: "booked" },
];

const NODES = [
  { icon: MessageCircle, label: "WhatsApp" },
  { icon: Sparkles, label: "Agente IA" },
  { icon: CalendarCheck, label: "Calendar" },
  { icon: Sheet, label: "Planilla" },
];

/** Qué nodo del flujo se enciende en cada paso de la conversación. */
const ACTIVE_NODE = [0, 1, 1, 0, 1, 2, 3];

export function Hero() {
  const [step, setStep] = useState(0);
  const [cycle, setCycle] = useState(0);
  const [tasks, setTasks] = useState(1284);

  useEffect(() => {
    const delay = step >= SCRIPT.length - 1 ? 3600 : SCRIPT[step].from === "typing" ? 1100 : 1500;
    const t = setTimeout(() => {
      if (step >= SCRIPT.length - 1) {
        setStep(0);
        setCycle((c) => c + 1);
      } else {
        setStep((s) => s + 1);
      }
    }, delay);
    return () => clearTimeout(t);
  }, [step]);

  useEffect(() => {
    const t = setInterval(() => setTasks((n) => n + 1 + Math.floor(Math.random() * 3)), 2200);
    return () => clearInterval(t);
  }, []);

  // Luz que sigue al mouse.
  const mx = useMotionValue(-400);
  const my = useMotionValue(-400);
  const sx = useSpring(mx, { stiffness: 120, damping: 20 });
  const sy = useSpring(my, { stiffness: 120, damping: 20 });
  const spotlight = useMotionTemplate`radial-gradient(520px circle at ${sx}px ${sy}px, rgb(34 211 238 / 0.10), transparent 70%)`;

  const visible = SCRIPT.slice(0, step + 1).filter((s, i) => s.from !== "typing" || i === step);

  return (
    <section
      className="relative isolate overflow-hidden"
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mx.set(e.clientX - r.left);
        my.set(e.clientY - r.top);
      }}
    >
      <div className="grid-bg absolute inset-0 -z-10" />
      <motion.div className="pointer-events-none absolute inset-0 -z-10" style={{ background: spotlight }} />
      <div className="absolute -top-40 left-1/2 -z-10 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-cyan-500/20 blur-[120px]" />
      <div className="absolute top-60 -right-40 -z-10 h-[360px] w-[360px] rounded-full bg-navy blur-[90px]" />

      <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 pt-16 pb-24 md:pt-24 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs text-mist-200"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute h-full w-full animate-ping rounded-full bg-ok opacity-70" />
              <span className="relative h-2 w-2 rounded-full bg-ok" />
            </span>
            <CountUp value={tasks} duration={0.6} className="font-mono text-cyan-300" /> tareas resueltas hoy por nuestros agentes
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="mt-6 font-display text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-5xl lg:text-6xl"
          >
            Tu negocio responde, agenda y hace seguimiento{" "}
            <span className="text-gradient">mientras vos atendés.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="mt-6 max-w-xl text-lg leading-relaxed text-mist-200"
          >
            Diseñamos agentes de IA conectados a tu WhatsApp, tu agenda y tus planillas. Y desde tu panel ves cada turno,
            cada respuesta y cada hora que te ahorran, en vivo.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="mt-9 flex flex-wrap gap-3"
          >
            <Link href="#planes" className="btn btn-primary px-6 py-3 text-base">
              Ver planes
            </Link>
            <Link href="#calculadora" className="btn btn-ghost px-6 py-3 text-base">
              ¿Cuánto tiempo me ahorra?
            </Link>
          </motion.div>
        </div>

        {/* Demo: la conversación y el flujo que se enciende */}
        <motion.div
          initial={{ opacity: 0, scale: 0.94, rotateX: 8 }}
          animate={{ opacity: 1, scale: 1, rotateX: 0 }}
          transition={{ duration: 1, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="relative mx-auto w-full max-w-md [perspective:1200px]"
        >
          <div className="glass relative rounded-3xl p-4 shadow-[0_40px_120px_-30px_rgb(34_211_238/0.35)]">
            <div className="flex items-center gap-3 border-b border-white/5 px-2 pb-3">
              <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-cyan-300 to-sky-400 text-sm font-bold text-ink-950">
                A
              </div>
              <div className="text-sm">
                <p className="font-semibold">Estética Aurora</p>
                <p className="text-xs text-ok">responde al instante</p>
              </div>
            </div>

            <div className="flex h-[300px] flex-col justify-end gap-2.5 overflow-hidden px-1 pt-3" key={cycle}>
              <AnimatePresence initial={false} mode="popLayout">
                {visible.map((s, i) => (
                  <motion.div
                    key={`${cycle}-${i}-${s.from}`}
                    layout
                    initial={{ opacity: 0, y: 16, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className={s.from === "client" ? "self-end" : "self-start"}
                  >
                    {s.from === "typing" ? (
                      <div className="flex gap-1 rounded-2xl rounded-bl-sm bg-ink-800 px-4 py-3">
                        {[0, 1, 2].map((d) => (
                          <motion.span
                            key={d}
                            className="h-1.5 w-1.5 rounded-full bg-mist-400"
                            animate={{ y: [0, -4, 0] }}
                            transition={{ repeat: Infinity, duration: 0.8, delay: d * 0.15 }}
                          />
                        ))}
                      </div>
                    ) : s.from === "booked" ? (
                      <motion.div
                        initial={{ rotate: -4 }}
                        animate={{ rotate: 0 }}
                        className="flex items-center gap-3 rounded-2xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm"
                      >
                        <motion.span
                          initial={{ scale: 0 }}
                          animate={{ scale: [0, 1.3, 1] }}
                          className="grid h-7 w-7 place-items-center rounded-full bg-ok text-ink-950"
                        >
                          <Check className="h-4 w-4" strokeWidth={3} />
                        </motion.span>
                        <span>
                          <b className="font-semibold">Turno confirmado</b>
                          <span className="block text-xs text-mist-200">Mañana 16:00 · cargado en la agenda</span>
                        </span>
                      </motion.div>
                    ) : (
                      <p
                        className={`max-w-[260px] rounded-2xl px-3.5 py-2.5 text-sm leading-snug ${
                          s.from === "client" ? "rounded-br-sm bg-cyan-400 text-ink-950" : "rounded-bl-sm bg-ink-800 text-mist-50"
                        }`}
                      >
                        {s.text}
                      </p>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>

          {/* Flujo */}
          <div className="mt-5 flex items-center justify-between px-2">
            {NODES.map((n, i) => {
              const on = ACTIVE_NODE[step] === i;
              const done = ACTIVE_NODE[step] > i || step === SCRIPT.length - 1;
              const Icon = n.icon;
              return (
                <div key={n.label} className="flex flex-1 items-center last:flex-none">
                  <div className="flex flex-col items-center gap-1.5">
                    <motion.div
                      animate={{
                        scale: on ? 1.12 : 1,
                        boxShadow: on ? "0 0 0 6px rgb(34 211 238 / .15), 0 0 30px rgb(34 211 238 / .6)" : "0 0 0 0 rgb(0 0 0 / 0)",
                      }}
                      className={`grid h-11 w-11 place-items-center rounded-xl border transition-colors duration-500 ${
                        on || done ? "border-cyan-400/60 bg-cyan-400/15 text-cyan-300" : "border-white/10 bg-ink-850 text-mist-500"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </motion.div>
                    <span className="text-[11px] text-mist-400">{n.label}</span>
                  </div>
                  {i < NODES.length - 1 && (
                    <div className="relative mx-1.5 mb-5 h-px flex-1 overflow-hidden bg-white/10">
                      {(on || done) && (
                        <motion.span
                          className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-cyan-300 to-transparent"
                          initial={{ x: "-100%" }}
                          animate={{ x: "220%" }}
                          transition={{ repeat: Infinity, duration: 1.1, ease: "linear" }}
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
