import type { ReactNode } from "react";
import { ClientPanel } from "@/components/client-panel";

// El panel depende de la sesión: se arma en el navegador, no en el prerender.
export const instant = false;

export default function ClientLayout({ children }: { children: ReactNode }) {
  return <ClientPanel>{children}</ClientPanel>;
}
