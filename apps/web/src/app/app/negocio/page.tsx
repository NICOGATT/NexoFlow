"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, Clock, Plus, Scissors, Store, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageTitle } from "@/components/shell";
import { ErrorNote, Spinner } from "@/components/ui";
import { api, ApiError, type BusinessProfile, type Weekday } from "@/lib/api";
import { useMe } from "@/lib/me-context";

const DAYS: { key: Weekday; label: string }[] = [
  { key: "1", label: "Lunes" },
  { key: "2", label: "Martes" },
  { key: "3", label: "Miércoles" },
  { key: "4", label: "Jueves" },
  { key: "5", label: "Viernes" },
  { key: "6", label: "Sábado" },
  { key: "7", label: "Domingo" },
];

type Service = BusinessProfile["servicios"][number];
const newService = (): Service => ({ nombre: "", duracionMin: 30, precio: null, descripcion: "" });

/** Lo que el asistente sabe del negocio: servicios, precios, horarios y datos para responder. */
export default function BusinessPage() {
  const me = useMe();
  const router = useRouter();
  const canEdit = me?.role === "CLIENT_OWNER";
  const [profile, setProfile] = useState<BusinessProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<BusinessProfile>("/me/business")
      .then(setProfile)
      .catch((err) => {
        if (err instanceof ApiError && err.status === 402) router.replace("/plan");
        else setError((err as Error).message);
      });
  }, [router]);

  if (!profile) return error ? <ErrorNote>{error}</ErrorNote> : <div className="skeleton h-96 max-w-3xl" />;

  const set = (patch: Partial<BusinessProfile>) => {
    setSaved(false);
    setProfile({ ...profile, ...patch });
  };
  const setService = (i: number, patch: Partial<Service>) =>
    set({ servicios: profile.servicios.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const toggleDay = (day: Weekday, open: boolean) => {
    const horario = { ...profile.horario };
    if (open) horario[day] = { abre: "09:00", cierra: "18:00" };
    else delete horario[day];
    set({ horario });
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      // Las filas sin nombre se descartan en vez de frenar el guardado.
      const body = { ...profile!, servicios: profile!.servicios.filter((s) => s.nombre.trim()) };
      setProfile(await api<BusinessProfile>("/me/business", { method: "PUT", json: body }));
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="max-w-3xl space-y-4">
      <PageTitle title="Tu negocio" subtitle="Lo que sabe tu asistente para responder y dar turnos. Los cambios valen desde el próximo mensaje." />
      {!canEdit && me && <p className="text-sm text-mist-400">Solo el dueño de la cuenta puede cambiar estos datos.</p>}

      <fieldset disabled={!canEdit} className="space-y-4">
        <Section icon={Store} title="Datos">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="rubro">Rubro</label>
              <input id="rubro" className="input" maxLength={80} placeholder="peluquería, centro de estética, consultorio…" value={profile.rubro} onChange={(e) => set({ rubro: e.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="direccion">Dirección</label>
              <input id="direccion" className="input" maxLength={200} value={profile.direccion} onChange={(e) => set({ direccion: e.target.value })} />
            </div>
          </div>
          <div className="mt-4">
            <label className="label" htmlFor="info">Información para tus clientes</label>
            <textarea
              id="info"
              rows={3}
              maxLength={1000}
              className="input resize-y"
              placeholder="Formas de pago, estacionamiento, qué traer, políticas de cancelación…"
              value={profile.info}
              onChange={(e) => set({ info: e.target.value })}
            />
          </div>
        </Section>

        <Section icon={Scissors} title="Servicios" hint="El asistente solo ofrece y agenda lo que está acá.">
          <ul className="space-y-3">
            <AnimatePresence initial={false}>
              {profile.servicios.map((s, i) => (
                <motion.li key={i} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="rounded-xl bg-ink-950/50 p-4">
                  <div className="grid gap-3 sm:grid-cols-[1fr_7rem_8rem_auto] sm:items-end">
                    <div>
                      <label className="label" htmlFor={`s-nombre-${i}`}>Servicio</label>
                      <input id={`s-nombre-${i}`} className="input" maxLength={80} required value={s.nombre} onChange={(e) => setService(i, { nombre: e.target.value })} />
                    </div>
                    <div>
                      <label className="label" htmlFor={`s-dur-${i}`}>Duración (min)</label>
                      <input id={`s-dur-${i}`} className="input" type="number" min={5} max={600} step={5} required value={s.duracionMin} onChange={(e) => setService(i, { duracionMin: Number(e.target.value) })} />
                    </div>
                    <div>
                      <label className="label" htmlFor={`s-precio-${i}`}>Precio</label>
                      <input
                        id={`s-precio-${i}`}
                        className="input"
                        type="number"
                        min={0}
                        placeholder="a confirmar"
                        value={s.precio ?? ""}
                        onChange={(e) => setService(i, { precio: e.target.value === "" ? null : Number(e.target.value) })}
                      />
                    </div>
                    <button type="button" className="btn btn-ghost px-3" aria-label={`Quitar ${s.nombre || "servicio"}`} onClick={() => set({ servicios: profile.servicios.filter((_, j) => j !== i) })}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <input
                    aria-label="Descripción"
                    className="input mt-3"
                    maxLength={300}
                    placeholder="Descripción corta (opcional): en qué consiste, para quién es…"
                    value={s.descripcion}
                    onChange={(e) => setService(i, { descripcion: e.target.value })}
                  />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {!profile.servicios.length && <p className="text-sm text-mist-400">Todavía no cargaste servicios: sin ellos, el asistente no puede dar turnos.</p>}
          {profile.servicios.length < 40 && (
            <button type="button" className="btn btn-ghost mt-3" onClick={() => set({ servicios: [...profile.servicios, newService()] })}>
              <Plus className="h-4 w-4" /> Agregar servicio
            </button>
          )}
        </Section>

        <Section icon={Clock} title="Horarios de atención" hint="El asistente solo ofrece turnos dentro de estos horarios y que estén libres en tu calendario.">
          <ul className="divide-y divide-white/5">
            {DAYS.map(({ key, label }) => {
              const h = profile.horario[key];
              return (
                <li key={key} className="flex flex-wrap items-center gap-3 py-2.5">
                  <label className="flex w-36 cursor-pointer items-center gap-2.5 text-sm">
                    <input type="checkbox" className="h-4 w-4 accent-cyan-400" checked={!!h} onChange={(e) => toggleDay(key, e.target.checked)} />
                    {label}
                  </label>
                  {h ? (
                    <div className="flex items-center gap-2 text-sm">
                      <input aria-label={`${label}: abre`} type="time" className="input w-32 py-1.5" required value={h.abre} onChange={(e) => set({ horario: { ...profile.horario, [key]: { ...h, abre: e.target.value } } })} />
                      <span className="text-mist-400">a</span>
                      <input aria-label={`${label}: cierra`} type="time" className="input w-32 py-1.5" required value={h.cierra} onChange={(e) => set({ horario: { ...profile.horario, [key]: { ...h, cierra: e.target.value } } })} />
                    </div>
                  ) : (
                    <span className="text-sm text-mist-500">Cerrado</span>
                  )}
                </li>
              );
            })}
          </ul>
        </Section>
      </fieldset>

      {error && <ErrorNote>{error}</ErrorNote>}
      {canEdit && (
        <div className="sticky bottom-4 flex items-center gap-4">
          <button className="btn btn-primary shadow-lg" disabled={saving}>
            {saving ? <Spinner /> : "Guardar cambios"}
          </button>
          {saved && (
            <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 text-sm text-ok" role="status">
              <Check className="h-4 w-4" /> Guardado. Tu asistente ya lo sabe.
            </motion.p>
          )}
        </div>
      )}
    </form>
  );
}

function Section({ icon: Icon, title, hint, children }: { icon: typeof Store; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-cyan-400/10 text-cyan-300">
          <Icon className="h-4.5 w-4.5" />
        </span>
        <div>
          <h2 className="font-semibold">{title}</h2>
          {hint && <p className="text-xs text-mist-400">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}
