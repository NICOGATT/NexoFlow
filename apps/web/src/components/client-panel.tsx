"use client";

import { CreditCard, Gift, LayoutDashboard, LifeBuoy, MessageCircle, Store, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Shell, type NavItem } from "@/components/shell";
import { Spinner, StatusPill } from "@/components/ui";
import { api, trialActive, trialDaysLeft, type Me } from "@/lib/api";
import { MeContext } from "@/lib/me-context";

const NAV: NavItem[] = [
  { href: "/app", label: "Resumen", icon: LayoutDashboard },
  { href: "/app/whatsapp", label: "WhatsApp", icon: MessageCircle },
  { href: "/app/negocio", label: "Tu negocio", icon: Store },
  { href: "/app/facturacion", label: "Facturación", icon: CreditCard },
  { href: "/app/soporte", label: "Soporte", icon: LifeBuoy },
  { href: "/app/cuenta", label: "Mi cuenta", icon: UserRound },
];

export function ClientPanel({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  // La hora se lee al llegar la sesión, nunca al dibujar: leerla en el prerender rompe el build.
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    api<Me>("/auth/me")
      .then((m) => {
        if (m.role === "ADMIN") return router.replace("/admin");
        setNow(Date.now());
        setMe(m);
      })
      .catch(() => router.replace("/login?next=/app"));
  }, [router]);

  // El marco y la página se dibujan enseguida; los datos de la sesión llegan después.
  const org = me?.organization;
  return (
    <MeContext.Provider value={me}>
      <Shell
        nav={NAV}
        title={org?.name ?? "Cargando…"}
        subtitle={org ? `Plan ${org.plan.name}` : undefined}
        badge={org ? <StatusPill status={org.status} /> : <Spinner className="h-4 w-4 text-cyan-300" />}
      >
        {now !== null && trialActive(me, now) && <TrialBanner days={trialDaysLeft(me, now)} />}
        {children}
      </Shell>
    </MeContext.Provider>
  );
}

function TrialBanner({ days }: { days: number }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-400/25 bg-cyan-400/[0.06] px-4 py-3 text-sm">
      <p className="flex items-center gap-2 text-mist-200">
        <Gift className="h-4 w-4 text-cyan-300" />
        Estás en la prueba gratis: {days === 1 ? "te queda 1 día" : `te quedan ${days} días`}.
      </p>
      <Link href="/plan" className="font-medium text-cyan-300 hover:underline">
        Activar mi plan
      </Link>
    </div>
  );
}
