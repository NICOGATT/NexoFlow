import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';

export type EvolutionState = 'open' | 'connecting' | 'close' | 'missing';

interface InstanceInfo {
  name: string;
  connectionStatus: string;
  ownerJid: string | null;
}

/**
 * Cliente mínimo de Evolution API v2. La clave vive solo en el servidor: el navegador recibe la imagen del QR
 * y el estado, nunca la clave ni el token de la instancia.
 */
@Injectable()
export class EvolutionClient {
  private readonly logger = new Logger(EvolutionClient.name);
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(config: ConfigService<Env, true>) {
    this.baseUrl = (config.get('EVOLUTION_URL', { infer: true }) ?? '').replace(/\/+$/, '');
    this.apiKey = config.get('EVOLUTION_API_KEY', { infer: true });
  }

  get enabled() {
    return this.baseUrl.length > 0 && this.apiKey.length > 0;
  }

  private async request<T>(
    path: string,
    init: Omit<RequestInit, 'headers'> & { headers?: Record<string, string>; allow404?: boolean } = {},
  ): Promise<T | null> {
    if (!this.enabled) throw new ServiceUnavailableException('La conexión de WhatsApp todavía no está disponible');
    const { allow404, ...rest } = init;
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        ...rest,
        headers: { apikey: this.apiKey, accept: 'application/json', 'content-type': 'application/json', ...rest.headers },
        signal: AbortSignal.timeout(15_000),
      });
    } catch (e) {
      this.logger.warn(`Evolution ${rest.method ?? 'GET'} ${path}: ${(e as Error).message}`);
      throw new ServiceUnavailableException('No pudimos hablar con el servicio de WhatsApp. Probá de nuevo en un rato.');
    }
    if (res.status === 404 && allow404) return null;
    if (!res.ok) {
      this.logger.warn(`Evolution ${rest.method ?? 'GET'} ${path} → ${res.status}`);
      throw new ServiceUnavailableException('El servicio de WhatsApp respondió con un error. Probá de nuevo en un rato.');
    }
    return (await res.json()) as T;
  }

  /** Crea la instancia, ya apuntada al workflow del cliente en n8n si se lo pasan. Devuelve el primer QR. */
  async createInstance(name: string, webhookUrl?: string): Promise<string | null> {
    const body: Record<string, unknown> = { instanceName: name, integration: 'WHATSAPP-BAILEYS', qrcode: true };
    if (webhookUrl) body.webhook = webhookConfig(webhookUrl);
    const res = await this.request<{ qrcode?: { base64?: string } }>('/instance/create', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return res?.qrcode?.base64 ?? null;
  }

  /** QR nuevo para vincular. null si la instancia ya está conectada o no existe. */
  async qr(name: string): Promise<string | null> {
    const res = await this.request<{ base64?: string }>(`/instance/connect/${encodeURIComponent(name)}`, { allow404: true });
    return res?.base64 ?? null;
  }

  async state(name: string): Promise<EvolutionState> {
    const res = await this.request<{ instance?: { state?: string } }>(
      `/instance/connectionState/${encodeURIComponent(name)}`,
      { allow404: true },
    );
    if (!res) return 'missing';
    const s = res.instance?.state;
    return s === 'open' || s === 'connecting' ? s : 'close';
  }

  /** Número vinculado, solo dígitos (de "5491122334455@s.whatsapp.net"). */
  async ownerNumber(name: string): Promise<string | null> {
    const res = await this.request<InstanceInfo[]>(`/instance/fetchInstances?instanceName=${encodeURIComponent(name)}`, {
      allow404: true,
    });
    return ownerDigits(res?.[0]?.ownerJid ?? null);
  }

  /** Manda los mensajes de esta instancia al workflow del cliente. */
  async setWebhook(name: string, url: string): Promise<void> {
    await this.request(`/webhook/set/${encodeURIComponent(name)}`, {
      method: 'POST',
      body: JSON.stringify({ webhook: webhookConfig(url) }),
    });
  }

  async logout(name: string): Promise<void> {
    await this.request(`/instance/logout/${encodeURIComponent(name)}`, { method: 'DELETE', allow404: true }).catch(() => null);
  }
}

export function ownerDigits(jid: string | null): string | null {
  const digits = jid?.split('@')[0]?.split(':')[0]?.replace(/\D/g, '');
  return digits ? digits : null;
}

/** Igual que el bot original: solo mensajes nuevos, en un único webhook. */
const webhookConfig = (url: string) => ({ enabled: true, url, byEvents: false, base64: false, events: ['MESSAGES_UPSERT'] });
