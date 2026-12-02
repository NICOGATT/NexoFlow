"use client";

import { motion } from "motion/react";
import { Check, Eye, EyeOff, KeyRound } from "lucide-react";
import { useState } from "react";
import { PageTitle } from "@/components/shell";
import { ErrorNote, Spinner } from "@/components/ui";
import { api } from "@/lib/api";

export const MIN_PASSWORD = 10;

/** Página "Mi cuenta", igual para el admin y para los clientes. */
export function AccountPage() {
  return (
    <div>
      <PageTitle title="Mi cuenta" subtitle="Cambiá la contraseña con la que entrás al panel." />
      <ChangePasswordForm />
    </div>
  );
}

function ChangePasswordForm() {
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const newPassword = String(f.get("newPassword"));
    setError(null);
    setDone(false);
    if (newPassword !== f.get("confirm")) return setError("Las dos contraseñas nuevas no coinciden");

    setSaving(true);
    try {
      await api("/auth/password", { method: "POST", json: { currentPassword: f.get("currentPassword"), newPassword } });
      form.reset();
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const type = show ? "text" : "password";
  return (
    <section className="card max-w-lg p-6">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-400/10 text-cyan-300">
          <KeyRound className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-semibold">Contraseña</h2>
          <p className="text-xs text-mist-400">Al cambiarla se cierran las sesiones abiertas en otros dispositivos.</p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div>
          <label className="label" htmlFor="currentPassword">Contraseña actual</label>
          <input id="currentPassword" name="currentPassword" type={type} autoComplete="current-password" required className="input" />
        </div>
        <div>
          <label className="label" htmlFor="newPassword">Contraseña nueva</label>
          <input id="newPassword" name="newPassword" type={type} autoComplete="new-password" required minLength={MIN_PASSWORD} maxLength={200} className="input" />
          <p className="mt-1 text-xs text-mist-500">Mínimo {MIN_PASSWORD} caracteres.</p>
        </div>
        <div>
          <label className="label" htmlFor="confirm">Repetí la contraseña nueva</label>
          <input id="confirm" name="confirm" type={type} autoComplete="new-password" required minLength={MIN_PASSWORD} maxLength={200} className="input" />
        </div>
        <button type="button" onClick={() => setShow((s) => !s)} className="inline-flex items-center gap-2 text-xs text-mist-400 hover:text-white">
          {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} {show ? "Ocultar" : "Mostrar"} contraseñas
        </button>

        {error && <ErrorNote>{error}</ErrorNote>}
        {done && (
          <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-2 text-sm text-ok" role="status">
            <Check className="h-4 w-4" /> Listo, tu contraseña cambió.
          </motion.p>
        )}
        <div>
          <button className="btn btn-primary" disabled={saving}>{saving ? <Spinner /> : "Cambiar contraseña"}</button>
        </div>
      </form>
    </section>
  );
}
