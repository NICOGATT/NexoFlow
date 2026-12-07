"use client";

import { AnimatePresence, motion } from "motion/react";
import { Building2, CornerDownLeft, LayoutDashboard, LifeBuoy, Search, Workflow } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { StatusPill } from "@/components/ui";
import { api } from "@/lib/api";

type Item = { id: string; label: string; hint?: string; href: string; status?: string; kind: "page" | "org" };

const PAGES: Item[] = [
  { id: "p-home", label: "Resumen", href: "/admin", kind: "page" },
  { id: "p-orgs", label: "Clientes", href: "/admin/clientes", kind: "page" },
  { id: "p-workflows", label: "Workflows", href: "/admin/workflows", kind: "page" },
  { id: "p-support", label: "Soporte", href: "/admin/soporte", kind: "page" },
];

/** ⌘K / Ctrl+K: saltar a cualquier cliente o sección. */
export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [orgs, setOrgs] = useState<Item[]>([]);
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  function show() {
    setQ("");
    setSel(0);
    setOpen(true);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQ("");
        setSel(0);
        setOpen((o) => !o);
      } else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const focus = setTimeout(() => input.current?.focus(), 10);
    api<{ id: string; name: string; status: string; plan: { name: string } }[]>("/admin/organizations")
      .then((rows) => setOrgs(rows.map((o) => ({ id: o.id, label: o.name, hint: o.plan.name, status: o.status, href: `/admin/clientes/${o.id}`, kind: "org" }))))
      .catch(() => null);
    return () => clearTimeout(focus);
  }, [open]);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    const all = [...PAGES, ...orgs];
    return term ? all.filter((i) => i.label.toLowerCase().includes(term) || i.hint?.toLowerCase().includes(term)) : all;
  }, [q, orgs]);

  function go(item: Item | undefined) {
    if (!item) return;
    setOpen(false);
    router.push(item.href);
  }

  return (
    <>
      <button
        onClick={show}
        className="glass fixed right-5 bottom-5 z-40 hidden items-center gap-2 rounded-full px-4 py-2 text-sm text-mist-200 shadow-lg sm:flex"
      >
        <Search className="h-4 w-4" /> Buscar <kbd className="rounded bg-white/10 px-1.5 font-mono text-xs">Ctrl K</kbd>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[15vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-ink-950/70 backdrop-blur-sm" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ scale: 0.96, y: -10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.96, y: -10 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-ink-900 shadow-2xl"
              role="dialog"
              aria-label="Buscar"
            >
              <div className="flex items-center gap-3 border-b border-white/5 px-4">
                <Search className="h-4 w-4 text-mist-400" />
                <input
                  ref={input}
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setSel(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
                    if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
                    if (e.key === "Enter") go(results[sel]);
                  }}
                  placeholder="Buscar cliente o sección…"
                  className="h-14 flex-1 bg-transparent outline-none placeholder:text-mist-500"
                />
              </div>
              <ul className="max-h-80 overflow-y-auto p-2">
                {results.map((r, i) => {
                  const Icon = r.kind === "org" ? Building2 : r.href.includes("soporte") ? LifeBuoy : r.href.includes("workflows") ? Workflow : LayoutDashboard;
                  return (
                    <li key={r.id}>
                      <button
                        onMouseEnter={() => setSel(i)}
                        onClick={() => go(r)}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${i === sel ? "bg-cyan-400/10 text-white" : "text-mist-200"}`}
                      >
                        <Icon className="h-4 w-4 text-mist-400" />
                        <span className="flex-1">{r.label}{r.hint && <span className="ml-2 text-xs text-mist-500">{r.hint}</span>}</span>
                        {r.status && <StatusPill status={r.status} />}
                        {i === sel && <CornerDownLeft className="h-3.5 w-3.5 text-mist-400" />}
                      </button>
                    </li>
                  );
                })}
                {!results.length && <li className="px-3 py-6 text-center text-sm text-mist-400">Sin resultados</li>}
              </ul>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
