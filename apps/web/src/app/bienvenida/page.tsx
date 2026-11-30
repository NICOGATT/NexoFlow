"use client";

import { AnimatePresence, motion } from "motion/react";
import { BarChart3, Bot, LifeBuoy, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Logo, Spinner } from "@/components/ui";
import { api, type Me } from "@/lib/api";
import { useEvents } from "@/lib/use-events";

type Phase = "confirming" | "done" | "assembling" | "ready";

const CARDS = [
  { icon: Bot, title: "Tus automatizaciones", body: "Ya empezamos a construirlas. Vas a ver cuándo se encienden." },
  { icon: BarChart3, title: "Resultados en vivo", body: "Cada tarea que resuelven aparece en tu panel al instante." },
  { icon: LifeBuoy, title: "Soporte directo", body: "Pedí cambios o consultá lo que necesites desde un ticket." },
];

/**
 * Después del pago: espera la confirmación (evento SSE o consulta), dibuja el check y arma el panel
 * frente al cliente. Es el primer momento "wow" del producto.
 */
export default function WelcomePage() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("confirming");
  const [me, setMe] = useState<Me | null>(null);
  const activated = useRef(false);

  const activate = useCallback((m: Me) => {
    if (activated.current) return;
    activated.current = true;
    setMe(m);
    setPhase("done");
    setTimeout(() => setPhase("assembling"), 1500);
    setTimeout(() => setPhase("ready"), 3300);
    void api("/me/organization/welcome-seen", { method: "POST" }).catch(() => null);
  }, []);

  const check = useCallback(async () => {
    const m = await api<Me>("/auth/me").catch(() => null);
    if (!m) return router.replace("/login");
    if (m.role === "ADMIN") return router.replace("/admin");
    setMe(m);
    if (m.organization?.status === "ACTIVE") activate(m);
  }, [activate, router]);

  useEvents((e) => {
    if (e.type === "account.activated" || e.type === "account.status_changed") void check();
  });

  // El webhook puede llegar antes o después que el usuario: consulto también cada 2 s, hasta 60 s.
  useEffect(() => {
    const first = setTimeout(() => void check(), 0);
    let n = 0;
    const t = setInterval(() => {
      if (activated.current || ++n > 30) return clearInterval(t);
      void check();
    }, 2000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [check]);

  const first = me?.name.split(" ")[0];

  return (
    <div className="relative isolate grid min-h-screen place-items-center overflow-hidden px-5">
      <div className="grid-bg absolute inset-0 -z-10" />
      <motion.div
        className="absolute left-1/2 top-1/2 -z-10 h-[620px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-500/20 blur-[140px]"
        animate={{ scale: phase === "confirming" ? [1, 1.08, 1] : 1.3, opacity: phase === "confirming" ? 0.6 : 1 }}
        transition={{ duration: 2.4, repeat: phase === "confirming" ? Infinity : 0 }}
      />

      <div className="w-full max-w-3xl text-center">
        <AnimatePresence mode="wait">
          {phase === "confirming" && (
            <motion.div key="c" exit={{ opacity: 0, scale: 0.9 }} className="flex flex-col items-center gap-5">
              <Spinner className="h-10 w-10 text-cyan-300" />
              <p className="font-display text-xl">Confirmando tu pago…</p>
              <p className="text-sm text-mist-400">Esto tarda unos segundos.</p>
            </motion.div>
          )}

          {phase !== "confirming" && (
            <motion.div key="w" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center">
              <motion.div layout className="relative grid h-24 w-24 place-items-center">
                <motion.span
                  className="absolute inset-0 rounded-full border-2 border-ok"
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: [0.6, 1, 1.6], opacity: [0, 1, 0] }}
                  transition={{ duration: 1.2, times: [0, 0.4, 1] }}
                />
                <motion.svg viewBox="0 0 52 52" className="h-24 w-24">
                  <motion.circle cx="26" cy="26" r="24" fill="rgb(52 211 153 / .12)" stroke="#34d399" strokeWidth="2" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6 }} />
                  <motion.path d="M15 27 l7 7 l15 -16" fill="none" stroke="#34d399" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.5 }} />
                </motion.svg>
              </motion.div>

              <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }} className="eyebrow mt-6">
                Pago confirmado
              </motion.p>
              <motion.h1
                initial={{ opacity: 0, y: 16, filter: "blur(8px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                transition={{ delay: 1, duration: 0.8 }}
                className="mt-3 font-display text-4xl font-extrabold tracking-tight sm:text-5xl"
              >
                {first ? `${first}, te damos la bienvenida.` : "Te damos la bienvenida."}
              </motion.h1>
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.3 }} className="mt-3 text-lg text-mist-200">
                {me?.organization?.name} ya tiene su espacio. Así se arma tu panel:
              </motion.p>

              {(phase === "assembling" || phase === "ready") && (
                <div className="mt-10 grid w-full gap-4 sm:grid-cols-3">
                  {CARDS.map((c, i) => (
                    <motion.div
                      key={c.title}
                      initial={{ opacity: 0, y: 40, rotateX: -30 }}
                      animate={{ opacity: 1, y: 0, rotateX: 0 }}
                      transition={{ delay: i * 0.25, type: "spring", stiffness: 140, damping: 16 }}
                      className="glass rounded-2xl p-5 text-left [transform-style:preserve-3d]"
                    >
                      <c.icon className="h-6 w-6 text-cyan-300" />
                      <p className="mt-3 font-semibold">{c.title}</p>
                      <p className="mt-1 text-sm text-mist-200">{c.body}</p>
                    </motion.div>
                  ))}
                </div>
              )}

              {phase === "ready" && (
                <motion.button
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="btn btn-primary mt-10 px-8 py-3.5 text-base"
                  onClick={() => router.push("/app")}
                >
                  <Sparkles className="h-4 w-4" /> Entrar a mi panel
                </motion.button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="absolute bottom-6 left-1/2 -translate-x-1/2 opacity-60">
        <Logo />
      </div>
    </div>
  );
}
