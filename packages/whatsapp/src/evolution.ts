import { toWhatsAppDigits } from '@pulse/shared';
import type {
  ConnectionStatus,
  NormalizedConnectionEvent,
  NormalizedInboundMessage,
  NumberCheckResult,
  ProviderAccountConfig,
  QrCodeResult,
  SendResult,
  SendTextInput,
  WhatsAppProvider,
} from './types';

/**
 * Evolution API v2 provider implementation (self-hosted QR-code WhatsApp gateway).
 */
export class EvolutionProvider implements WhatsAppProvider {
  readonly providerName = 'evolution' as const;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly instanceName: string;

  constructor(config: ProviderAccountConfig) {
    this.baseUrl = (config.evolutionApiUrl || process.env.EVOLUTION_API_URL || 'http://localhost:8080').replace(/\/+$/, '');
    this.apiKey = config.evolutionApiKey || process.env.EVOLUTION_API_KEY || '';
    this.instanceName = config.evolutionInstanceName || '';
    if (!this.instanceName) {
      throw new Error(`EvolutionProvider requires evolutionInstanceName for account "${config.name}"`);
    }
  }

  private async request(path: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; data: any }> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(this.apiKey ? { apikey: this.apiKey } : {}),
      ...(init.headers as Record<string, string> | undefined),
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(url, { ...init, headers, signal: controller.signal });
      let data: any = null;
      const text = await res.text();
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = { raw: text };
        }
      }
      return { ok: res.ok, status: res.status, data };
    } finally {
      clearTimeout(timeout);
    }
  }

  async createInstance(webhookUrl: string): Promise<{ created: boolean; raw?: unknown }> {
    const body = {
      instanceName: this.instanceName,
      qrcode: true,
      integration: 'WHATSAPP-BAILEYS',
      webhook: {
        url: webhookUrl,
        byEvents: false,
        base64: false,
        events: ['MESSAGES_UPSERT', 'CONNECTION_UPDATE', 'QRCODE_UPDATED'],
      },
    };

    const res = await this.request('/instance/create', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    if (res.ok) {
      return { created: true, raw: res.data };
    }

    // Instance may already exist (HTTP 403 / 409) — configure its webhook instead
    if (res.status === 403 || res.status === 409) {
      await this.request(`/webhook/set/${encodeURIComponent(this.instanceName)}`, {
        method: 'POST',
        body: JSON.stringify({
          webhook: {
            enabled: true,
            url: webhookUrl,
            webhookByEvents: false,
            webhookBase64: false,
            events: ['MESSAGES_UPSERT', 'CONNECTION_UPDATE', 'QRCODE_UPDATED'],
          },
        }),
      }).catch(() => null);
      return { created: false, raw: res.data };
    }

    throw new Error(`Evolution createInstance failed (${res.status}): ${JSON.stringify(res.data)}`);
  }

  async getQrCode(): Promise<QrCodeResult> {
    const res = await this.request(`/instance/connect/${encodeURIComponent(this.instanceName)}`, {
      method: 'GET',
    });

    if (!res.ok) {
      throw new Error(`Evolution getQrCode failed (${res.status}): ${JSON.stringify(res.data)}`);
    }

    const d = res.data || {};
    if (d?.instance?.state === 'open' || d?.state === 'open') {
      return { connected: true, raw: d };
    }

    return {
      base64: d.base64 || d?.qrcode?.base64 || null,
      code: d.code || d?.qrcode?.code || null,
      pairingCode: d.pairingCode || null,
      connected: false,
      raw: d,
    };
  }

  async getConnectionStatus(): Promise<ConnectionStatus> {
    try {
      const res = await this.request(`/instance/connectionState/${encodeURIComponent(this.instanceName)}`, {
        method: 'GET',
      });

      if (!res.ok) {
        return { connected: false, state: 'close', raw: res.data };
      }

      const rawState = String(res.data?.instance?.state || res.data?.state || '').toLowerCase();
      const state: ConnectionStatus['state'] =
        rawState === 'open'
          ? 'open'
          : rawState === 'connecting'
            ? 'connecting'
            : rawState === 'close'
              ? 'close'
              : 'unknown';

      const ownerJid = res.data?.instance?.ownerJid || res.data?.instance?.wuid;
      const phoneNumber = typeof ownerJid === 'string' ? `+${ownerJid.split('@')[0].replace(/\D/g, '')}` : null;

      return {
        connected: state === 'open',
        state,
        phoneNumber,
        raw: res.data,
      };
    } catch (err: any) {
      return {
        connected: false,
        state: 'close',
        raw: { error: err?.message || 'Network error' },
      };
    }
  }

  /**
   * Checks whether a phone number is registered on WhatsApp via Evolution API v2.
   * Uses POST /chat/whatsappNumbers/{instanceName}.
   * Fails open (checked: false, exists: true) on transient network/API errors
   * so genuine customers aren't silently dropped during brief outages.
   */
  async checkNumberExists(phone: string): Promise<NumberCheckResult> {
    try {
      const number = toWhatsAppDigits(phone);
      const res = await this.request(`/chat/whatsappNumbers/${encodeURIComponent(this.instanceName)}`, {
        method: 'POST',
        body: JSON.stringify({ numbers: [number] }),
      });

      if (!res.ok) {
        return {
          checked: false,
          exists: true,
          error: `Evolution check failed (${res.status})`,
          raw: res.data,
        };
      }

      const list = Array.isArray(res.data) ? res.data : [];
      const match = list[0];
      if (!match || typeof match.exists !== 'boolean') {
        return {
          checked: false,
          exists: true,
          error: 'Unexpected Evolution whatsappNumbers response',
          raw: res.data,
        };
      }

      return {
        checked: true,
        exists: Boolean(match.exists),
        jid: match.jid || null,
        raw: match,
      };
    } catch (err: any) {
      return {
        checked: false,
        exists: true,
        error: err?.message || 'Network error during WhatsApp number check',
      };
    }
  }

  async sendText(input: SendTextInput): Promise<SendResult> {
    try {
      const number = toWhatsAppDigits(input.to);
      if (input.mediaUrl) {
        const res = await this.request(`/message/sendMedia/${encodeURIComponent(this.instanceName)}`, {
          method: 'POST',
          body: JSON.stringify({
            number,
            mediatype: 'image',
            media: input.mediaUrl,
            caption: input.body,
          }),
        });
        if (!res.ok) {
          return {
            success: false,
            error: `Evolution sendMedia failed (${res.status}): ${JSON.stringify(res.data)}`,
            retryable: res.status >= 500 || res.status === 429,
            raw: res.data,
          };
        }
        return {
          success: true,
          providerMessageId: res.data?.key?.id || res.data?.id || undefined,
          raw: res.data,
        };
      }

      const res = await this.request(`/message/sendText/${encodeURIComponent(this.instanceName)}`, {
        method: 'POST',
        body: JSON.stringify({
          number,
          text: input.body,
        }),
      });

      if (!res.ok) {
        return {
          success: false,
          error: `Evolution sendText failed (${res.status}): ${JSON.stringify(res.data)}`,
          retryable: res.status >= 500 || res.status === 429,
          raw: res.data,
        };
      }

      return {
        success: true,
        providerMessageId: res.data?.key?.id || res.data?.id || undefined,
        raw: res.data,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Evolution send error',
        retryable: true,
      };
    }
  }

  async disconnect(): Promise<boolean> {
    const res = await this.request(`/instance/logout/${encodeURIComponent(this.instanceName)}`, {
      method: 'DELETE',
    });
    return res.ok;
  }
}

/**
 * Parses an Evolution API webhook payload into normalized inbound messages or connection events.
 */
export function parseEvolutionWebhook(payload: any): {
  messages: NormalizedInboundMessage[];
  connectionEvent?: NormalizedConnectionEvent;
} {
  const event = String(payload?.event || '').toLowerCase();
  const instance = String(payload?.instance || '');
  const data = payload?.data;
  const messages: NormalizedInboundMessage[] = [];

  if (event === 'connection.update' || event === 'connection_update') {
    const rawState = String(data?.state || '').toLowerCase();
    const state: NormalizedConnectionEvent['state'] =
      rawState === 'open' ? 'open' : rawState === 'connecting' ? 'connecting' : 'close';
    const jid = data?.wuid || data?.ownerJid;
    return {
      messages,
      connectionEvent: {
        provider: 'evolution',
        instanceOrPhoneId: instance,
        state,
        phoneNumber: typeof jid === 'string' ? `+${jid.split('@')[0].replace(/\D/g, '')}` : undefined,
        raw: payload,
      },
    };
  }

  if (event === 'messages.upsert' || event === 'messages_upsert') {
    const items = Array.isArray(data) ? data : data ? [data] : [];
    for (const item of items) {
      const key = item?.key;
      if (!key?.remoteJid || key.remoteJid.endsWith('@g.us') || key.remoteJid === 'status@broadcast') {
        continue; // ignore group chats and status broadcasts
      }
      const msg = item?.message || {};
      const body =
        msg.conversation ||
        msg.extendedTextMessage?.text ||
        msg.imageMessage?.caption ||
        msg.videoMessage?.caption ||
        msg.buttonsResponseMessage?.selectedDisplayText ||
        msg.listResponseMessage?.title ||
        '';

      if (!body.trim()) continue;

      const tsRaw = item?.messageTimestamp;
      const timestamp = tsRaw ? new Date(Number(tsRaw) * 1000) : new Date();
      const rawPhone = String(key.remoteJid).split('@')[0];

      messages.push({
        provider: 'evolution',
        providerMessageId: String(key.id || `evo_${Date.now()}_${Math.random()}`),
        instanceOrPhoneId: instance,
        fromPhone: rawPhone.startsWith('+') ? rawPhone : `+${rawPhone.replace(/\D/g, '')}`,
        senderName: item?.pushName || undefined,
        body: body.trim(),
        timestamp: Number.isNaN(timestamp.getTime()) ? new Date() : timestamp,
        fromMe: Boolean(key.fromMe),
        raw: item,
      });
    }
  }

  return { messages };
}
