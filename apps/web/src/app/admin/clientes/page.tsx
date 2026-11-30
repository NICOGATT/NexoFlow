"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageTitle } from "@/components/shell";
import { StatusPill } from "@/components/ui";
import { api } from "@/lib/api";
import { date, money } from "@/lib/format";

interface OrgRow {
  id: string;
  name: string;
  status: string;
  plan: { name: string; monthlyAmount: number; currency: string };
  nextChargeAt: string | null;
  automations: number;
  users: number;
  createdAt: string;
}

export default function OrgsPage() {
  const [rows, setRows] = useState<OrgRow[] | null>(null);
  useEffect(() => {
    api<OrgRow[]>("/admin/organizations").then(setRows).catch(() => setRows([]));
  }, []);

  return (
    <div>
      <PageTitle title="Clientes" subtitle={rows ? `${rows.length} organizaciones` : undefined} />
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-mist-400">
            <tr className="border-b border-white/5">
              <th className="px-5 py-3 font-medium">Cliente</th>
              <th className="px-5 py-3 font-medium">Estado</th>
              <th className="px-5 py-3 font-medium">Plan</th>
              <th className="px-5 py-3 font-medium">Automatizaciones</th>
              <th className="px-5 py-3 font-medium">Próximo cobro</th>
            </tr>
          </thead>
          <tbody>
            {!rows
              ? [0, 1, 2].map((i) => (
                  <tr key={i}><td colSpan={5} className="px-5 py-2"><div className="skeleton h-8" /></td></tr>
                ))
              : rows.map((o, i) => (
                  <motion.tr key={o.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }} className="border-b border-white/5 last:border-0 hover:bg-white/[.03]">
                    <td className="px-5 py-3">
                      <Link href={`/admin/clientes/${o.id}`} className="font-medium hover:text-cyan-300">{o.name}</Link>
                      <p className="text-xs text-mist-500">desde {date(o.createdAt)}</p>
                    </td>
                    <td className="px-5 py-3"><StatusPill status={o.status} /></td>
                    <td className="px-5 py-3">{o.plan.name} <span className="text-mist-500">· {money(o.plan.monthlyAmount, o.plan.currency)}/mes</span></td>
                    <td className="px-5 py-3 tabular-nums">{o.automations}</td>
                    <td className="px-5 py-3 text-mist-200">{o.nextChargeAt ? date(o.nextChargeAt) : "—"}</td>
                  </motion.tr>
                ))}
          </tbody>
        </table>
        {rows && !rows.length && <p className="p-8 text-center text-sm text-mist-400">Todavía no hay clientes.</p>}
      </div>
    </div>
  );
}
