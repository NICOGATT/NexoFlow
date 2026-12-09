"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, MessageCircle, QrCode, RefreshCw, Smartphone, Store, Unplug } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { PageTitle } from "@/components/shell";
import { ErrorNote, Spinner } from "@/components/ui";
import { api, ApiError, type BusinessProfile, type WhatsappStatus } from "@/lib/api";
import { date } from "@/lib/format";
import { useMe } from "@/lib/me-context";
import { useEvents } from "@/lib/use-events";

/** WhatsApp renueva el QR cada ~40 s: pedimos uno nuevo antes de que venza. */
const QR_REFRESH_MS = 30_000;
const POLL_MS = 3_000;
/** Si nadie escanea en este tiempo, dejamos de pedir QRs hasta que toque el botón. */
const GIVE_UP_MS = 4 * 60_000;

type View = WhatsappStatus | { state: "loading" };

export default function WhatsappPage() {
  const me = useMe();
  const router = useRouter();
  const isOwner = me?.role === "CLIENT_OWNER";
  const [view, setView] = useState<View>({ state: "loading" });
  const [qr, setQr] = useState<string | null>(null);
  const [qrAt, setQrAt] = useState(0);
  const [idle, setIdle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const startedAt = useRef(0);
  const [noServices, setNoServices] = useState(false);

  useEffect(() => {
    api<BusinessProfile>("/me/business")
      .then((p) => setNoServices(p.servicios.length === 0))
      .catch(() => null);
  }, []);

  const handleError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 402) return router.replace("/plan");
      setError((err as Error).message);
    },
    [router],
  );

  const refresh = useCallback(async () => {
    try {
      const s = await api<WhatsappStatus>("/me/whatsapp");
      setView(s);
      if (s.state === "connected") setQr(null);
      return s;
    } catch (err) {
      handleError(err);
      // Un número repetido se desvincula del lado del servidor: vuelve a pedir QR.
      if (err instanceof ApiError && err.status === 409) {
        setQr(null);
        setView({ state: "none", number: null, connectedAt: null });
      }
      return null;
    }
  }, [handleError]);

  const requestQr = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const s = await api<WhatsappStatus>("/me/whatsapp/connect", { method: "POST" });
      setView(s);
      setQr(s.qr ?? null);
      setQrAt(Date.now());
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  }, [handleError]);

  const start = useCallback(() => {
    startedAt.current = Date.now();
    setIdle(false);
    void requestQr();
  }, [requestQr]);

  // Primera carga: si quedó una vinculación a medias, sigue con un QR nuevo.
  useEffect(() => {
    const t = setTimeout(async () => {
      const s = await refresh();
      if (s?.state === "pending" && isOwner) start();
    }, 0);
    return () => clearTimeout(t);
  }, [refresh, start, isOwner]);

  // Mientras se ve el QR: consulta el estado y lo renueva antes de que venza.
  const waiting = view.state === "pending" && !!qr && !idle;
  useEffect(() => {
    if (!waiting) return;
    const poll = setInterval(() => {
      if (Date.now() - startedAt.current > GIVE_UP_MS) {
        setIdle(true);
        return;
      }
      void refresh();
    }, POLL_MS);
    const renew = setTimeout(() => void requestQr(), Math.max(0, QR_REFRESH_MS - (Date.now() - qrAt)));
    return () => {
      clearInterval(poll);
      clearTimeout(renew);
    };
  }, [waiting, qrAt, refresh, requestQr]);

  useEvents((e) => {
    if (e.type === "whatsapp.updated") void refresh();
  });

  async function disconnect() {
    if (!window.confirm("¿Desvincular este WhatsApp? El bot deja de responder hasta que escanees un QR de nuevo.")) return;
    setBusy(true);
    setError(null);
    try {
      await api("/me/whatsapp", { method: "DELETE" });
      setQr(null);
      setView({ state: "none", number: null, connectedAt: null });
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageTitle title="Tu WhatsApp" subtitle="Conectá el número de tu negocio para que el asistente responda por vos." />
      {noServices && view.state !== "loading" && view.state !== "unavailable" && (
        <Link href="/app/negocio" className="card mb-4 flex max-w-3xl items-center gap-3 p-4 transition-colors hover:border-cyan-400/40">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-warn/12 text-warn">
            <Store className="h-5 w-5" />
          </span>
          <span className="flex-1 text-sm">
            <span className="block font-medium text-white">Cargá tus servicios y horarios</span>
            <span className="text-mist-400">Sin eso, tu asistente responde pero no puede dar turnos.</span>
          </span>
          <ArrowRight className="h-4 w-4 text-mist-400" />
        </Link>
      )}
      {error && (
        <div className="mb-4 max-w-3xl">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
      <AnimatePresence mode="wait">
        {view.state === "loading" && <div key="loading" className="skeleton h-80 max-w-3xl" />}

        {view.state === "unavailable" && (
          <Panel key="unavailable" icon={MessageCircle} title="Todavía no está disponible">
            <p className="text-mist-200">Estamos terminando de preparar la conexión. Escribinos por Soporte y te ayudamos a conectarlo.</p>
          </Panel>
        )}

        {view.state === "connected" && (
          <motion.section key="connected" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="card max-w-3xl p-8">
            <div className="flex flex-col items-center text-center">
              <motion.span
                initial={{ scale: 0, rotate: -30 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 16 }}
                className="grid h-16 w-16 place-items-center rounded-full bg-ok/15 text-ok ring-1 ring-ok/40"
              >
                <Check className="h-8 w-8" strokeWidth={3} />
              </motion.span>
              <h2 className="mt-5 font-display text-2xl font-bold">¡Tu WhatsApp está conectado!</h2>
              {view.number && <p className="mt-2 font-mono text-lg text-cyan-300">{formatNumber(view.number)}</p>}
              {view.connectedAt && <p className="mt-1 text-sm text-mist-400">Conectado el {date(view.connectedAt)}</p>}
              <p className="mt-5 max-w-md text-sm text-mist-200">
                Dejá el teléfono con internet y no cierres la sesión desde <span className="text-white">Dispositivos vinculados</span>: si se desvincula, te avisamos acá para escanear de nuevo.
              </p>
              {isOwner && (
                <button className="btn btn-ghost mt-6" onClick={disconnect} disabled={busy}>
                  {busy ? <Spinner className="h-4 w-4" /> : <Unplug className="h-4 w-4" />} Desvincular
                </button>
              )}
            </div>
          </motion.section>
        )}

        {(view.state === "none" || view.state === "pending") && (
          <motion.section key="link" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="card grid max-w-3xl gap-8 p-6 sm:p-8 md:grid-cols-[1fr_auto]">
            <div>
              <h2 className="font-display text-xl font-bold">Vinculalo en un minuto</h2>
              <ol className="mt-5 space-y-4 text-sm">
                <Step n={1}>Abrí WhatsApp en el teléfono de tu negocio.</Step>
                <Step n={2}>
                  Entrá a <span className="text-white">Configuración</span> (o los tres puntos ⋮) → <span className="text-white">Dispositivos vinculados</span>.
                </Step>
                <Step n={3}>
                  Tocá <span className="text-white">Vincular un dispositivo</span> y apuntá la cámara al código.
                </Step>
              </ol>
              <p className="mt-6 flex gap-2 text-xs text-mist-400">
                <Smartphone className="h-4 w-4 shrink-0" />
                Te recomendamos WhatsApp Business con un número del negocio, no el personal.
              </p>
            </div>

            <div className="flex flex-col items-center">
              <div className="relative grid h-64 w-64 place-items-center overflow-hidden rounded-2xl bg-white p-3 shadow-[0_20px_60px_-25px_rgb(34_211_238/0.6)]">
                <AnimatePresence mode="wait">
                  {qr && !idle ? (
                    <motion.img
                      key={qr}
                      src={qr}
                      alt="Código QR para vincular WhatsApp"
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      className="h-full w-full"
                    />
                  ) : (
                    <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center gap-3 text-ink-900">
                      {busy ? <Spinner className="h-8 w-8" /> : <QrCode className="h-14 w-14 opacity-25" />}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              {waiting && (
                <p className="mt-4 flex items-center gap-2 text-xs text-mist-400" role="status">
                  <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-cyan-300" /> Esperando que lo escanees…
                </p>
              )}
              {isOwner ? (
                (!qr || idle) && (
                  <button className="btn btn-primary mt-4" onClick={start} disabled={busy}>
                    {idle ? <RefreshCw className="h-4 w-4" /> : <QrCode className="h-4 w-4" />} {idle ? "Generar otro código" : "Mostrar código QR"}
                  </button>
                )
              ) : (
                <p className="mt-4 max-w-56 text-center text-xs text-mist-400">El dueño de la cuenta es quien conecta el WhatsApp.</p>
              )}
            </div>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}

function Panel({ icon: Icon, title, children }: { icon: typeof MessageCircle; title: string; children: React.ReactNode }) {
  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="card max-w-3xl p-6">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-400/10 text-cyan-300">
          <Icon className="h-5 w-5" />
        </span>
        <h2 className="font-semibold">{title}</h2>
      </div>
      <div className="mt-4">{children}</div>
    </motion.section>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-cyan-400/15 text-xs font-bold text-cyan-300">{n}</span>
      <span className="pt-0.5 text-mist-200">{children}</span>
    </li>
  );
}

/** 5491122334455 → +54 9 11 2233-4455 (Argentina); otros países, con + y espacios cada tanto. */
function formatNumber(digits: string) {
  const ar = /^549(\d{2})(\d{4})(\d{4})$/.exec(digits);
  if (ar) return `+54 9 ${ar[1]} ${ar[2]}-${ar[3]}`;
  return `+${digits}`;
}
