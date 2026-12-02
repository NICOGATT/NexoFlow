"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { MIN_PASSWORD } from "@/components/account";
import { AuthShell } from "@/components/auth-shell";
import { ErrorNote, Spinner } from "@/components/ui";
import { api, homeFor, type Me } from "@/lib/api";

// El token se lee una vez y se guarda acá, porque después se borra de la barra de direcciones.
let linkToken: string | null = null;
function readLinkToken(): string | null {
  const t = new URLSearchParams(window.location.hash.slice(1)).get("t");
  if (t) linkToken = t;
  return linkToken;
}
const noSubscribe = () => () => {};

/** Llega desde el link del mail: /restablecer#t=<token>. El token va en el "#" para que no viaje al servidor. */
export function ResetForm() {
  const router = useRouter();
  // En el prerender no hay URL: undefined hasta que carga en el navegador.
  const token = useSyncExternalStore(noSubscribe, readLinkToken, () => undefined);
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Saca el token de la barra de direcciones y del historial.
    if (token) window.history.replaceState(null, "", window.location.pathname);
  }, [token]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password"));
    setError(null);
    if (password !== f.get("confirm")) return setError("Las dos contraseñas no coinciden");

    setLoading(true);
    try {
      await api("/auth/reset-password", { method: "POST", json: { token, password } });
      const me = await api<Me>("/auth/me");
      router.replace(homeFor(me));
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  if (token === undefined) return <AuthShell title="Contraseña nueva"><div className="skeleton h-40" /></AuthShell>;

  if (!token) {
    return (
      <AuthShell title="Este link no sirve" subtitle="Le falta una parte. Abrilo de nuevo desde el mail o pedí uno nuevo.">
        <Link href="/recuperar" className="btn btn-primary w-full py-3">Pedir un link nuevo</Link>
      </AuthShell>
    );
  }

  const type = show ? "text" : "password";
  return (
    <AuthShell title="Elegí tu contraseña nueva" subtitle="Al guardarla entrás a tu panel y se cierran las sesiones abiertas en otros dispositivos.">
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="password">Contraseña nueva</label>
          <input id="password" name="password" type={type} autoComplete="new-password" required minLength={MIN_PASSWORD} maxLength={200} className="input" />
          <p className="mt-1 text-xs text-mist-500">Mínimo {MIN_PASSWORD} caracteres.</p>
        </div>
        <div>
          <label className="label" htmlFor="confirm">Repetila</label>
          <input id="confirm" name="confirm" type={type} autoComplete="new-password" required minLength={MIN_PASSWORD} maxLength={200} className="input" />
        </div>
        <button type="button" onClick={() => setShow((s) => !s)} className="inline-flex items-center gap-2 text-xs text-mist-400 hover:text-white">
          {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />} {show ? "Ocultar" : "Mostrar"} contraseñas
        </button>
        {error && (
          <ErrorNote>
            {error} {error.includes("Pedí uno nuevo") && <Link href="/recuperar" className="underline">Pedir link</Link>}
          </ErrorNote>
        )}
        <button className="btn btn-primary w-full py-3" disabled={loading}>
          {loading ? <Spinner /> : "Guardar y entrar"}
        </button>
      </form>
    </AuthShell>
  );
}
