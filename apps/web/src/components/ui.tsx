"use client";

import { animate, motion, useInView, useMotionValue, useTransform } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { num, STATUS_LABEL } from "@/lib/format";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 font-display font-bold tracking-tight">
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
        <defs>
          <linearGradient id="nf-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#67e8f9" />
            <stop offset="1" stopColor="#38bdf8" />
          </linearGradient>
        </defs>
        <rect x="1" y="1" width="30" height="30" rx="9" fill="#0b2e63" stroke="url(#nf-g)" strokeOpacity=".5" />
        <path d="M9 22V10l14 12V10" fill="none" stroke="url(#nf-g)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="9" cy="10" r="2.2" fill="#67e8f9" />
        <circle cx="23" cy="22" r="2.2" fill="#38bdf8" />
      </svg>
      {!compact && (
        <span className="text-[1.15rem]">
          Nexo<span className="text-cyan-300">Flow</span>
        </span>
      )}
    </span>
  );
}

/** Número que sube hasta su valor cuando aparece en pantalla, y vuelve a animar si cambia. */
export function CountUp({ value, digits = 0, duration = 1.4, className }: { value: number; digits?: number; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => num(v, digits));

  useEffect(() => {
    if (!inView) return;
    const controls = animate(mv, value, { duration, ease: [0.16, 1, 0.3, 1] });
    return () => controls.stop();
  }, [inView, value, duration, mv]);

  return <motion.span ref={ref} className={className}>{text}</motion.span>;
}

/** Aparece con un fundido hacia arriba al entrar en pantalla. */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 24, filter: "blur(6px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.7, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

const PILL: Record<string, string> = {
  ACTIVE: "bg-ok/12 text-ok ring-ok/30",
  SUCCESS: "bg-ok/12 text-ok ring-ok/30",
  PAID: "bg-ok/12 text-ok ring-ok/30",
  RESOLVED: "bg-ok/12 text-ok ring-ok/30",
  PAST_DUE: "bg-warn/12 text-warn ring-warn/30",
  PENDING_PAYMENT: "bg-warn/12 text-warn ring-warn/30",
  WAITING_CLIENT: "bg-warn/12 text-warn ring-warn/30",
  BUILDING: "bg-sky-400/12 text-sky-400 ring-sky-400/30",
  TRIALING: "bg-cyan-400/12 text-cyan-300 ring-cyan-400/30",
  OPEN: "bg-sky-400/12 text-sky-400 ring-sky-400/30",
  PAUSED: "bg-mist-400/12 text-mist-200 ring-mist-400/30",
  CANCELED: "bg-mist-400/12 text-mist-200 ring-mist-400/30",
  ERROR: "bg-bad/12 text-bad ring-bad/30",
  FAILED: "bg-bad/12 text-bad ring-bad/30",
  SUSPENDED: "bg-bad/12 text-bad ring-bad/30",
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const live = status === "ACTIVE";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${PILL[status] ?? PILL.PAUSED}`}>
      <span className={`h-1.5 w-1.5 rounded-full bg-current ${live ? "animate-pulse-soft" : ""}`} />
      {label ?? STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function LiveDot({ on }: { on: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs font-medium text-mist-400">
      <span className="relative flex h-2.5 w-2.5">
        {on && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" />}
        <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${on ? "bg-ok" : "bg-mist-500"}`} />
      </span>
      {on ? "En vivo" : "Conectando…"}
    </span>
  );
}

/** Gráfico de área que se dibuja de izquierda a derecha. */
export function AreaChart({ points, height = 180, highlightLast = true }: { points: { label: string; value: number }[]; height?: number; highlightLast?: boolean }) {
  const w = 600;
  const h = height;
  const max = Math.max(1, ...points.map((p) => p.value)) * 1.15;
  const step = points.length > 1 ? w / (points.length - 1) : w;
  const xy = points.map((p, i) => [i * step, h - (p.value / max) * (h - 12) - 4] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${w},${h} L0,${h} Z`;
  const last = xy.at(-1);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-full w-full overflow-visible" preserveAspectRatio="none" role="img" aria-label="Ejecuciones por día">
      <defs>
        <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#22d3ee" stopOpacity=".35" />
          <stop offset="1" stopColor="#22d3ee" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1="0" x2={w} y1={h * f} y2={h * f} stroke="rgb(148 197 255 / .07)" strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />
      ))}
      <motion.path d={area} fill="url(#area-fill)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2, delay: 0.5 }} />
      <motion.path
        d={line}
        fill="none"
        stroke="#22d3ee"
        strokeWidth="2.5"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.6, ease: [0.65, 0, 0.35, 1] }}
      />
      {highlightLast && last && (
        <motion.circle
          cx={last[0]}
          cy={last[1]}
          r="5"
          fill="#040b1a"
          stroke="#67e8f9"
          strokeWidth="2.5"
          vectorEffect="non-scaling-stroke"
          initial={{ scale: 0 }}
          animate={{ scale: 1, cy: last[1] }}
          transition={{ delay: 1.5, type: "spring", stiffness: 260, damping: 18 }}
        />
      )}
    </svg>
  );
}

export function Spinner({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <motion.p
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-lg border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad"
      role="alert"
    >
      {children}
    </motion.p>
  );
}

/** Interruptor accesible (role="switch"). Muestra un spinner mientras `busy`. */
export function Switch({ checked, onChange, busy = false, disabled = false, label }: { checked: boolean; onChange: () => void; busy?: boolean; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled || busy}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 disabled:cursor-not-allowed disabled:opacity-60 ${checked ? "bg-ok" : "bg-white/15"}`}
    >
      <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`}>
        {busy && <Spinner className="h-3 w-3 text-ink-900" />}
      </span>
    </button>
  );
}
