"use client";

import { motion } from "motion/react";
import { LogOut, Menu, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";
import { Logo } from "@/components/ui";
import { api } from "@/lib/api";

export type NavItem = { href: string; label: string; icon: LucideIcon };

/** Marco de los paneles: menú lateral en escritorio, cajón en celular. */
export function Shell({ nav, title, subtitle, children, badge }: { nav: NavItem[]; title: string; subtitle?: string; children: ReactNode; badge?: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
  }

  // En rutas con un id en la URL (/admin/clientes/[id]) la ruta no se conoce al compilar y usePathname
  // suspende: el menú se prerenderiza sin resaltar y se marca la sección activa al llegar al navegador.
  const close = () => setOpen(false);
  const links = (
    <Suspense fallback={<NavLinks nav={nav} pathname={null} onNavigate={close} />}>
      <ActiveNavLinks nav={nav} onNavigate={close} />
    </Suspense>
  );

  const side = (
    <div className="flex h-full flex-col gap-8 p-5">
      <Link href={nav[0].href}>
        <Logo />
      </Link>
      <div className="min-w-0">
        <p className="truncate font-display font-semibold">{title}</p>
        {subtitle && <p className="truncate text-xs text-mist-400">{subtitle}</p>}
        {badge && <div className="mt-2">{badge}</div>}
      </div>
      {links}
      <button onClick={logout} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-mist-400 hover:text-white">
        <LogOut className="h-4.5 w-4.5" /> Salir
      </button>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-white/5 bg-ink-900/60 lg:block">{side}</aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <motion.aside
            initial={{ x: -280 }}
            animate={{ x: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 34 }}
            className="relative h-full w-72 border-r border-white/5 bg-ink-900"
          >
            <button className="absolute top-5 right-4 text-mist-400" onClick={() => setOpen(false)} aria-label="Cerrar menú">
              <X className="h-5 w-5" />
            </button>
            {side}
          </motion.aside>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-white/5 bg-ink-950/80 px-4 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Abrir menú">
            <Menu className="h-5 w-5" />
          </button>
          <Logo />
        </div>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}

function ActiveNavLinks(props: { nav: NavItem[]; onNavigate: () => void }) {
  return <NavLinks {...props} pathname={usePathname()} />;
}

function NavLinks({ nav, pathname, onNavigate }: { nav: NavItem[]; pathname: string | null; onNavigate: () => void }) {
  return (
    <nav className="flex flex-1 flex-col gap-1">
      {nav.map((item) => {
        const active = pathname !== null && (item.href === pathname || (item.href !== nav[0].href && pathname.startsWith(item.href)));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${active ? "text-white" : "text-mist-400 hover:text-white"}`}
          >
            {active && (
              <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl border border-cyan-400/25 bg-cyan-400/10" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
            )}
            <item.icon className="relative h-4.5 w-4.5" />
            <span className="relative">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function PageTitle({ title, subtitle, right }: { title: string; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-mist-200">{subtitle}</p>}
      </motion.div>
      {right}
    </div>
  );
}
