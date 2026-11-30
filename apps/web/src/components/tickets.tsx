"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Lock, MessageSquarePlus, Send } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ErrorNote, Spinner, StatusPill } from "@/components/ui";
import { api } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import { useEvents } from "@/lib/use-events";

interface TicketRow {
  id: string;
  subject: string;
  status: string;
  priority: string;
  updatedAt: string;
  organization: { id: string; name: string };
  _count: { messages: number };
}
interface TicketDetail extends Omit<TicketRow, "_count"> {
  messages: { id: string; body: string; internal: boolean; createdAt: string; author: { id: string; name: string; role: string } }[];
}

/** Soporte compartido: `admin` cambia las rutas y suma notas internas y cambio de estado. */
export function Tickets({ admin = false }: { admin?: boolean }) {
  const base = admin ? "/admin/tickets" : "/me/tickets";
  const [list, setList] = useState<TicketRow[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const loadList = useCallback(() => api<TicketRow[]>(base).then(setList).catch(() => setList([])), [base]);
  useEffect(() => {
    void loadList();
  }, [loadList]);
  useEvents((e) => {
    if (e.type === "ticket.updated") void loadList();
  });

  if (openId) return <Thread id={openId} base={base} admin={admin} onBack={() => { setOpenId(null); void loadList(); }} />;

  return (
    <div>
      {!admin && (
        <div className="mb-4">
          {creating ? (
            <NewTicket onDone={(id) => { setCreating(false); void loadList(); if (id) setOpenId(id); }} />
          ) : (
            <button className="btn btn-primary" onClick={() => setCreating(true)}>
              <MessageSquarePlus className="h-4 w-4" /> Nuevo pedido
            </button>
          )}
        </div>
      )}
      <div className="card divide-y divide-white/5">
        {!list ? (
          <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12" />)}</div>
        ) : list.length === 0 ? (
          <p className="p-8 text-center text-sm text-mist-400">{admin ? "No hay tickets." : "Todavía no abriste ningún pedido. Si necesitás un cambio, escribinos."}</p>
        ) : (
          list.map((t, i) => (
            <motion.button
              key={t.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              onClick={() => setOpenId(t.id)}
              className="flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-white/[.03]"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{t.subject}</p>
                <p className="text-xs text-mist-400">
                  {admin && `${t.organization.name} · `}
                  {t._count.messages} mensajes · {timeAgo(t.updatedAt)}
                </p>
              </div>
              <StatusPill status={t.status} />
            </motion.button>
          ))
        )}
      </div>
    </div>
  );
}

function NewTicket({ onDone }: { onDone: (id?: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setSending(true);
    try {
      const t = await api<{ id: string }>("/me/tickets", { method: "POST", json: { subject: f.get("subject"), body: f.get("body") } });
      onDone(t.id);
    } catch (err) {
      setError((err as Error).message);
      setSending(false);
    }
  }
  return (
    <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} onSubmit={submit} className="card space-y-3 overflow-hidden p-5">
      <input name="subject" required minLength={3} maxLength={160} placeholder="¿Qué necesitás?" className="input" />
      <textarea name="body" required rows={4} maxLength={5000} placeholder="Contanos el detalle" className="input resize-y" />
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="flex gap-2">
        <button className="btn btn-primary" disabled={sending}>{sending ? <Spinner /> : "Enviar"}</button>
        <button type="button" className="btn btn-ghost" onClick={() => onDone()}>Cancelar</button>
      </div>
    </motion.form>
  );
}

function Thread({ id, base, admin, onBack }: { id: string; base: string; admin: boolean; onBack: () => void }) {
  const [t, setT] = useState<TicketDetail | null>(null);
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const [sending, setSending] = useState(false);

  const load = useCallback(() => api<TicketDetail>(`${base}/${id}`).then(setT).catch(() => null), [base, id]);
  useEffect(() => {
    void load();
  }, [load]);
  useEvents((e) => {
    if (e.type === "ticket.updated" && e.data.ticketId === id) void load();
  });

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    await api(`${base}/${id}/messages`, { method: "POST", json: admin ? { body, internal } : { body } }).catch(() => null);
    setBody("");
    setSending(false);
    void load();
  }

  async function setStatus(status: string) {
    await api(`${base}/${id}`, { method: "PATCH", json: { status } }).catch(() => null);
    void load();
  }

  return (
    <div>
      <button onClick={onBack} className="mb-4 inline-flex items-center gap-2 text-sm text-mist-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> Volver
      </button>
      {!t ? (
        <div className="skeleton h-64" />
      ) : (
        <div className="card p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/5 pb-4">
            <div>
              <h2 className="font-display text-xl font-semibold">{t.subject}</h2>
              {admin && <p className="text-sm text-mist-400">{t.organization.name}</p>}
            </div>
            <div className="flex items-center gap-2">
              <StatusPill status={t.status} />
              {admin && t.status !== "RESOLVED" && (
                <button className="btn btn-ghost py-1.5 text-xs" onClick={() => setStatus("RESOLVED")}>Marcar resuelto</button>
              )}
            </div>
          </div>
          <ul className="space-y-3 py-5">
            <AnimatePresence initial={false} mode="popLayout">
              {t.messages.map((m) => {
                const team = m.author.role === "ADMIN";
                return (
                  <motion.li key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`flex ${team === admin ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm ${
                        m.internal ? "border border-warn/30 bg-warn/10" : team === admin ? "bg-cyan-400/15" : "bg-ink-800"
                      }`}
                    >
                      <p className="mb-1 flex items-center gap-1.5 text-xs text-mist-400">
                        {m.internal && <Lock className="h-3 w-3" />}
                        {team ? "Equipo NexoFlow" : m.author.name} · {timeAgo(m.createdAt)}
                      </p>
                      <p className="whitespace-pre-wrap">{m.body}</p>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
          <form onSubmit={send} className="flex flex-col gap-2 border-t border-white/5 pt-4 sm:flex-row sm:items-end">
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} placeholder="Escribí una respuesta" className="input flex-1 resize-y" />
            <div className="flex items-center gap-3">
              {admin && (
                <label className="flex items-center gap-2 text-xs text-mist-400">
                  <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} className="accent-amber-400" /> Nota interna
                </label>
              )}
              <button className="btn btn-primary" disabled={sending || !body.trim()} aria-label="Enviar">
                {sending ? <Spinner /> : <Send className="h-4 w-4" />}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
