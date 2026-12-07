import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';

export interface N8nExecution {
  id: string;
  workflowId: string;
  status: 'success' | 'error' | 'crashed' | 'canceled' | 'running' | 'waiting' | 'new' | 'unknown';
  startedAt: string | null;
  stoppedAt: string | null;
}

export interface N8nWorkflowSummary {
  id: string;
  name: string;
  active: boolean;
  tags: string[];
  updatedAt: string | null;
}

/** Cliente mínimo de la API pública de n8n (/api/v1). */
@Injectable()
export class N8nClient {
  private readonly logger = new Logger(N8nClient.name);
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(config: ConfigService<Env, true>) {
    this.baseUrl = config.get('N8N_URL', { infer: true }).replace(/\/$/, '');
    this.apiKey = config.get('N8N_API_KEY', { infer: true });
  }

  get enabled() {
    return this.apiKey.length > 0;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!this.enabled) throw new ServiceUnavailableException('n8n no está configurado');
    const res = await fetch(`${this.baseUrl}/api/v1${path}`, {
      ...init,
      headers: { 'X-N8N-API-KEY': this.apiKey, accept: 'application/json', ...init.headers },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      this.logger.warn(`n8n ${init.method ?? 'GET'} ${path} → ${res.status}`);
      throw new ServiceUnavailableException(`n8n respondió ${res.status}`);
    }
    return (await res.json()) as T;
  }

  /** Las más nuevas primero. */
  async recentExecutions(workflowId: string, limit = 50): Promise<N8nExecution[]> {
    const qs = new URLSearchParams({ workflowId, limit: String(limit), includeData: 'false' });
    const body = await this.request<{ data: N8nExecution[] }>(`/executions?${qs}`);
    return body.data.map((e) => ({ ...e, id: String(e.id) }));
  }

  async listWorkflows(): Promise<N8nWorkflowSummary[]> {
    const body = await this.request<{
      data: { id: string; name: string; active: boolean; isArchived?: boolean; updatedAt?: string; tags?: { name: string }[] }[];
    }>('/workflows?limit=250');
    return body.data
      .filter((w) => !w.isArchived)
      .map((w) => ({ id: w.id, name: w.name, active: w.active, tags: (w.tags ?? []).map((t) => t.name), updatedAt: w.updatedAt ?? null }));
  }

  /** Las últimas ejecuciones de todos los workflows juntas, las más nuevas primero (un solo pedido). */
  async latestExecutions(limit = 250): Promise<N8nExecution[]> {
    const qs = new URLSearchParams({ limit: String(limit), includeData: 'false' });
    const body = await this.request<{ data: N8nExecution[] }>(`/executions?${qs}`);
    return body.data.map((e) => ({ ...e, id: String(e.id), workflowId: String(e.workflowId) }));
  }

  async setActive(workflowId: string, active: boolean): Promise<void> {
    await this.request(`/workflows/${encodeURIComponent(workflowId)}/${active ? 'activate' : 'deactivate'}`, {
      method: 'POST',
    });
  }
}
