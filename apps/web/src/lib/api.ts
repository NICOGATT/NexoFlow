/** Cliente del navegador para la API de NestJS (vía el rewrite /api/*). */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body: unknown,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(`/api${path}`, {
    ...rest,
    credentials: "same-origin",
    headers: { accept: "application/json", ...(json !== undefined ? { "content-type": "application/json" } : {}), ...headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    cache: "no-store",
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const raw = (body as { message?: string | string[] } | null)?.message;
    const message = Array.isArray(raw) ? raw.map((m) => m.replace(/^\w+: /, "")).join(" · ") : raw ?? "Algo salió mal";
    throw new ApiError(res.status, message, body);
  }
  return body as T;
}

// ───────────── Tipos de respuesta ─────────────

export type AccountStatus = "TRIALING" | "PENDING_PAYMENT" | "ACTIVE" | "PAST_DUE" | "SUSPENDED" | "CANCELED";
export type Role = "ADMIN" | "CLIENT_OWNER" | "CLIENT_MEMBER";

export interface Plan {
  slug: string;
  name: string;
  tagline: string | null;
  features: string[];
  setupAmount: number;
  monthlyAmount: number;
  currency: string;
  automationLimit: number;
  /** Días de prueba gratis al registrarse (0 = sin prueba). */
  trialDays: number;
}

export interface Me {
  id: string;
  email: string;
  name: string;
  role: Role;
  organization: {
    id: string;
    name: string;
    logoUrl: string | null;
    status: AccountStatus;
    trialEndsAt: string | null;
    welcomeSeenAt: string | null;
    plan: { slug: string; name: string; monthlyAmount: number; setupAmount: number; currency: string };
  } | null;
}

export interface Dashboard {
  range: { from: string; to: string };
  totals: {
    runs: number;
    successes: number;
    errors: number;
    todayRuns: number;
    hoursSaved: number;
    successRate: number | null;
    outcomes: { label: string; count: number }[];
  };
  series: { date: string; runs: number; successes: number; errors: number }[];
  automations: {
    id: string;
    name: string;
    description: string | null;
    status: "BUILDING" | "ACTIVE" | "PAUSED" | "ERROR";
    outcomeLabel: string | null;
    minutesSavedPerRun: number;
    lastRunAt: string | null;
    runs30d: number;
    successRate: number | null;
    avgDurationMs: number | null;
    today: number;
  }[];
}

export interface Run {
  id: string;
  automationId: string;
  automationName: string;
  outcomeLabel: string | null;
  minutesSaved: number;
  status: "SUCCESS" | "ERROR" | "RUNNING";
  startedAt: string;
  durationMs: number;
}

export interface Payment {
  id: string;
  kind: "SETUP_PLUS_FIRST_MONTH" | "MONTHLY" | "ADJUSTMENT";
  setupAmount: number;
  subscriptionAmount: number;
  total: number;
  currency: string;
  status: "PAID" | "FAILED" | "REFUNDED";
  invoiceUrl: string | null;
  paidAt: string | null;
  createdAt: string;
}

/** Adónde va cada usuario después de entrar. */
export function homeFor(me: Me): string {
  if (me.role === "ADMIN") return "/admin";
  const status = me.organization?.status;
  if (status === "ACTIVE" || status === "PAST_DUE") return "/app";
  if (status === "TRIALING" && trialActive(me)) return "/app";
  return "/plan";
}

/** La prueba gratis sigue vigente (el estado puede tardar hasta una hora en pasar a PENDING_PAYMENT). */
export function trialActive(me: Me | null, now = Date.now()): boolean {
  const org = me?.organization;
  return org?.status === "TRIALING" && !!org.trialEndsAt && new Date(org.trialEndsAt).getTime() > now;
}

/** Días que le quedan a la prueba, redondeando para arriba ("te queda 1 día" hasta el último momento). */
export function trialDaysLeft(me: Me | null, now = Date.now()): number {
  const end = me?.organization?.trialEndsAt;
  return end ? Math.max(0, Math.ceil((new Date(end).getTime() - now) / 86_400_000)) : 0;
}

export type Weekday = "1" | "2" | "3" | "4" | "5" | "6" | "7";

/** "Tu negocio": lo que usa el bot para atender. Precios en la moneda del negocio, sin centavos. */
export interface BusinessProfile {
  rubro: string;
  direccion: string;
  info: string;
  servicios: { nombre: string; duracionMin: number; precio: number | null; descripcion: string }[];
  horario: Partial<Record<Weekday, { abre: string; cierra: string }>>;
}

export type WhatsappState = "unavailable" | "none" | "pending" | "connected";

export interface WhatsappStatus {
  state: WhatsappState;
  number: string | null;
  connectedAt: string | null;
  qr?: string | null;
}
