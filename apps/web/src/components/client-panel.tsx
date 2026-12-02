"use client";

import { CreditCard, LayoutDashboard, LifeBuoy, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Shell, type NavItem } from "@/components/shell";
import { Spinner, StatusPill } from "@/components/ui";
import { api, type Me } from "@/lib/api";
import { MeContext } from "@/lib/me-context";

const NAV: NavItem[] = [
  { href: "/app", label: "Resumen", icon: LayoutDashboard },
  { href: "/app/facturacion", label: "Facturación", icon: CreditCard },
  { href: "/app/soporte", label: "Soporte", icon: LifeBuoy },
  { href: "/app/cuenta", label: "Mi cuenta", icon: UserRound },
];

export function ClientPanel({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    api<Me>("/auth/me")
      .then((m) => {
        if (m.role === "ADMIN") return router.replace("/admin");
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
        {children}
      </Shell>
    </MeContext.Provider>
  );
}
