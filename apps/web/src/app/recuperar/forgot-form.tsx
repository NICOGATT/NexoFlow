"use client";

import { motion } from "motion/react";
import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { ErrorNote, Spinner } from "@/components/ui";
import { api } from "@/lib/api";

export function ForgotForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email"));
    setLoading(true);
    setError(null);
    try {
      await api("/auth/forgot-password", { method: "POST", json: { email } });
      setSentTo(email);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title="¿Olvidaste tu contraseña?" subtitle="Te mandamos un link a tu email para que elijas una nueva.">
      {sentTo ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4" role="status">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-cyan-400/10 text-cyan-300">
            <MailCheck className="h-6 w-6" />
          </span>
          <p className="text-mist-200">
            Si <span className="font-medium text-white">{sentTo}</span> tiene una cuenta, en unos minutos te llega el link. Vence en 30 minutos.
          </p>
          <p className="text-sm text-mist-400">¿No aparece? Revisá la carpeta de spam o pedilo de nuevo.</p>
          <button className="btn btn-ghost w-full" onClick={() => setSentTo(null)}>Pedir otro link</button>
        </motion.div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" required className="input" />
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <button className="btn btn-primary w-full py-3" disabled={loading}>
            {loading ? <Spinner /> : "Mandarme el link"}
          </button>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-mist-400">
        <Link href="/login" className="text-cyan-300 hover:underline">Volver a entrar</Link>
      </p>
    </AuthShell>
  );
}
