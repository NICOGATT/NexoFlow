export function money(cents: number, currency = "usd") {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: currency.toUpperCase(),
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export function num(n: number, digits = 0) {
  return new Intl.NumberFormat("es-AR", { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);
}

export function pct(ratio: number | null) {
  return ratio === null ? "—" : `${num(ratio * 100, ratio > 0.995 && ratio < 1 ? 1 : 0)}%`;
}

export function date(iso: string | Date) {
  return new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}

export function timeAgo(iso: string | Date | number, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 10) return "recién";
  if (s < 60) return `hace ${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}

export const STATUS_LABEL: Record<string, string> = {
  TRIALING: "En prueba",
  PENDING_PAYMENT: "Pago pendiente",
  ACTIVE: "Activa",
  PAST_DUE: "Pago vencido",
  SUSPENDED: "Suspendida",
  CANCELED: "Cancelada",
  BUILDING: "En construcción",
  PAUSED: "Pausada",
  ERROR: "Con errores",
  OPEN: "Abierto",
  WAITING_CLIENT: "Esperando tu respuesta",
  RESOLVED: "Resuelto",
};
