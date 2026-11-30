"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { CountUp, Reveal } from "@/components/ui";

/** Estimación simple: el 80 % de los mensajes repetitivos los resuelve el agente. */
export function SavingsCalculator() {
  const [messages, setMessages] = useState(60);
  const [minutes, setMinutes] = useState(4);
  const hours = Math.round((messages * minutes * 30 * 0.8) / 60);
  const days = Math.round((hours / 8) * 10) / 10;
  const fill = Math.min(1, hours / 400);

  return (
    <section id="calculadora" className="mx-auto max-w-6xl px-5 py-24">
      <Reveal>
        <p className="eyebrow">Calculadora</p>
        <h2 className="mt-3 max-w-2xl font-display text-3xl font-bold tracking-tight sm:text-4xl">
          ¿Cuántas horas por mes se te van respondiendo lo mismo?
        </h2>
      </Reveal>

      <Reveal delay={0.1} className="card mt-10 grid gap-10 p-6 sm:p-10 md:grid-cols-2">
        <div className="space-y-8">
          <Slider label="Mensajes que recibís por día" value={messages} min={10} max={300} step={5} onChange={setMessages} suffix=" mensajes" />
          <Slider label="Minutos que te lleva cada uno" value={minutes} min={1} max={12} step={1} onChange={setMinutes} suffix=" min" />
          <p className="text-sm text-mist-400">
            Calculamos que el agente resuelve 8 de cada 10 consultas sin que intervengas. El resto te llega ordenado.
          </p>
        </div>

        <div className="relative flex flex-col items-center justify-center overflow-hidden rounded-2xl bg-ink-950/60 p-8 text-center">
          <motion.div
            className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-cyan-500/25 to-transparent"
            animate={{ height: `${20 + fill * 80}%` }}
            transition={{ type: "spring", stiffness: 80, damping: 18 }}
          />
          <p className="relative text-sm text-mist-200">Recuperás cerca de</p>
          <p className="relative mt-2 font-display text-7xl font-extrabold tracking-tight text-cyan-300 tabular-nums">
            <CountUp value={hours} duration={0.5} />
            <span className="ml-2 text-3xl text-mist-200">h/mes</span>
          </p>
          <p className="relative mt-3 text-mist-200">
            Son <b className="text-white">{days.toLocaleString("es-AR")}</b> jornadas de trabajo que vuelven a ser tuyas.
          </p>
        </div>
      </Reveal>
    </section>
  );
}

function Slider(props: { label: string; value: number; min: number; max: number; step: number; suffix: string; onChange: (v: number) => void }) {
  const pctFill = ((props.value - props.min) / (props.max - props.min)) * 100;
  return (
    <label className="block">
      <span className="flex items-baseline justify-between">
        <span className="label mb-0">{props.label}</span>
        <span className="font-mono text-cyan-300">
          {props.value}
          {props.suffix}
        </span>
      </span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full accent-cyan-400"
        style={{ background: `linear-gradient(90deg, #22d3ee ${pctFill}%, rgb(255 255 255 / .08) ${pctFill}%)` }}
      />
    </label>
  );
}
