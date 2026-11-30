import type { ReactNode } from "react";
import { AdminPanel } from "@/components/admin-panel";

// El panel depende de la sesión: se arma en el navegador, no en el prerender.
export const instant = false;

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminPanel>{children}</AdminPanel>;
}
