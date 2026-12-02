"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AuthShell } from "@/components/auth-shell";
import { ErrorNote, Spinner } from "@/components/ui";
import { api, homeFor, type Me } from "@/lib/api";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    setError(null);
    try {
      await api("/auth/login", { method: "POST", json: { email: form.get("email"), password: form.get("password") } });
      const me = await api<Me>("/auth/me");
      const next = params.get("next");
      const home = homeFor(me);
      // Solo se respeta `next` si es una ruta interna y del mismo tipo de panel.
      router.replace(next && next.startsWith(home) && !next.startsWith("//") ? next : home);
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Entrá a tu panel" subtitle="Tus automatizaciones te están esperando.">
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required className="input" />
        </div>
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label className="label" htmlFor="password">Contraseña</label>
            <Link href="/recuperar" className="text-xs text-cyan-300 hover:underline">¿Olvidaste tu contraseña?</Link>
          </div>
          <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <button className="btn btn-primary w-full py-3" disabled={loading}>
          {loading ? <Spinner /> : "Entrar"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-mist-400">
        ¿Todavía no sos cliente?{" "}
        <Link href="/#planes" className="text-cyan-300 hover:underline">
          Mirá los planes
        </Link>
      </p>
    </AuthShell>
  );
}
