"use client";

import { useEffect, useRef, useState } from "react";

export type PortalEvent = { type: string; data: Record<string, unknown> };

const TYPES = [
  "account.activated",
  "account.status_changed",
  "payment.succeeded",
  "payment.failed",
  "execution.created",
  "automation.updated",
  "ticket.updated",
  "whatsapp.updated",
];

const EVENTS_URL = process.env.NEXT_PUBLIC_EVENTS_URL ?? "/api/events/stream";

/** Escucha el stream SSE de la API. EventSource reconecta solo si se corta. */
export function useEvents(onEvent: (e: PortalEvent) => void, enabled = true) {
  const handler = useRef(onEvent);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    handler.current = onEvent;
  });

  useEffect(() => {
    if (!enabled) return;
    const source = new EventSource(EVENTS_URL, { withCredentials: true });
    source.addEventListener("ready", () => setConnected(true));
    source.onerror = () => setConnected(false);
    for (const type of TYPES) {
      source.addEventListener(type, (msg) => {
        try {
          handler.current({ type, data: JSON.parse((msg as MessageEvent).data) });
        } catch {
          /* evento mal formado: se ignora */
        }
      });
    }
    return () => source.close();
  }, [enabled]);

  return connected;
}
