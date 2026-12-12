"use client";

import { Building2, LayoutDashboard, LifeBuoy, Tags, UserRound, Workflow } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { CommandPalette } from "@/components/command-palette";
import { Shell, type NavItem } from "@/components/shell";
import { Spinner } from "@/components/ui";
import { api, type Me } from "@/lib/api";

const NAV: NavItem[] = [
  { href: "/admin", label: "Resumen", icon: LayoutDashboard },
  { href: "/admin/clientes", label: "Clientes", icon: Building2 },
  { href: "/admin/workflows", label: "Workflows", icon: Workflow },
  { href: "/admin/planes", label: "Planes", icon: Tags },
  { href: "/admin/soporte", label: "Soporte", icon: LifeBuoy },
  { href: "/admin/cuenta", label: "Mi cuenta", icon: UserRound },
];

export function AdminPanel({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    api<Me>("/auth/me")
      .then((m) => (m.role === "ADMIN" ? setMe(m) : router.replace("/app")))
      .catch(() => router.replace("/login?next=/admin"));
  }, [router]);

  // El marco y la página se dibujan enseguida; la API rechaza igual a quien no sea admin.
  return (
    <Shell nav={NAV} title="Administración" subtitle={me?.email} badge={me ? undefined : <Spinner className="h-4 w-4 text-cyan-300" />}>
      <CommandPalette />
      {children}
    </Shell>
  );
}
