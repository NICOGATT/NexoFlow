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

export type AccountStatus = "PENDING_PAYMENT" | "ACTIVE" | "PAST_DUE" | "SUSPENDED" | "CANCELED";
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
  return "/plan";
}
