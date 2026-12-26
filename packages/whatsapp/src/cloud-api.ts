import crypto from 'crypto';
import { toWhatsAppDigits } from '@pulse/shared';
import type {
  ConnectionStatus,
  NormalizedInboundMessage,
  ProviderAccountConfig,
  SendResult,
  SendTemplateInput,
  SendTextInput,
  WhatsAppProvider,
} from './types';

/**
 * Official Meta WhatsApp Cloud API provider implementation (Graph API v21.0).
 * Supports template messages (outside 24h window), free-form replies (inside 24h window),
 * webhook challenge verification, HMAC signature verification, and inbound parsing.
 */
export class CloudApiProvider implements WhatsAppProvider {
  readonly providerName = 'cloud_api' as const;
  private readonly phoneNumberId: string;
  private readonly accessToken: string;
  private readonly graphVersion: string;

  constructor(config: ProviderAccountConfig) {
    this.phoneNumberId = config.metaPhoneNumberId || '';
    this.accessToken = config.metaAccessToken || '';
    this.graphVersion = config.metaGraphVersion || process.env.META_GRAPH_API_VERSION || 'v21.0';
    if (!this.phoneNumberId) {
      throw new Error(`CloudApiProvider requires metaPhoneNumberId for account "${config.name}"`);
    }
  }

  private get messagesEndpoint(): string {
    return `https://graph.facebook.com/${this.graphVersion}/${encodeURIComponent(this.phoneNumberId)}/messages`;
  }

  private async postJson(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: any }> {
    if (!this.accessToken) {
      return {
        ok: false,
        status: 401,
        data: { error: { message: 'META access token is not configured' } },
      };
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.accessToken}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, data };
    } finally {
      clearTimeout(timeout);
    }
  }

  async getConnectionStatus(): Promise<ConnectionStatus> {
    if (!this.accessToken) {
      return { connected: false, state: 'close', raw: { error: 'Missing Meta access token' } };
    }
    try {
      const url = `https://graph.facebook.com/${this.graphVersion}/${encodeURIComponent(this.phoneNumberId)}?fields=display_phone_number,verified_name,quality_rating`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${this.accessToken.trim()}` },
      });
      const data: any = await res.json().catch(() => null);
      if (!res.ok) {
        return {
          connected: false,
          state: 'close',
          raw: data || { error: { message: `Meta API HTTP ${res.status}` } },
        };
      }
      return {
        connected: true,
        state: 'open',
        phoneNumber: data?.display_phone_number || null,
        raw: data,
      };
    } catch (err: any) {
      return { connected: false, state: 'close', raw: { error: err?.message } };
    }
  }

  async sendText(input: SendTextInput): Promise<SendResult> {
    try {
      const to = toWhatsAppDigits(input.to);
      let payload: any;
      if (input.mediaUrl) {
        const kind =
          input.mediaType && input.mediaType !== 'sticker'
            ? input.mediaType
            : /\.(mp4|webm|mov)(\?|$)/i.test(input.mediaUrl)
              ? 'video'
              : /\.(mp3|ogg|m4a|wav)(\?|$)/i.test(input.mediaUrl)
                ? 'audio'
                : /\.(pdf|docx?|xlsx?|csv|txt)(\?|$)/i.test(input.mediaUrl)
                  ? 'document'
                  : 'image';

        if (kind === 'audio') {
          payload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to,
            type: 'audio',
            audio: { link: input.mediaUrl },
          };
        } else if (kind === 'document') {
          payload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to,
            type: 'document',
            document: {
              link: input.mediaUrl,
              ...(input.body ? { caption: input.body } : {}),
              ...(input.fileName ? { filename: input.fileName } : {}),
            },
          };
        } else if (kind === 'video') {
          payload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to,
            type: 'video',
            video: {
              link: input.mediaUrl,
              ...(input.body ? { caption: input.body } : {}),
            },
          };
        } else {
          payload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to,
            type: 'image',
            image: {
              link: input.mediaUrl,
              ...(input.body ? { caption: input.body } : {}),
            },
          };
        }
      } else {
        payload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          type: 'text',
          text: { preview_url: true, body: input.body },
        };
      }

      const res = await this.postJson(this.messagesEndpoint, payload);
      if (!res.ok) {
        return {
          success: false,
          error: res.data?.error?.message || `Meta Cloud API error (${res.status})`,
          retryable: res.status >= 500 || res.status === 429,
          raw: res.data,
        };
      }

      return {
        success: true,
        providerMessageId: res.data?.messages?.[0]?.id,
        raw: res.data,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Cloud API sendText error',
        retryable: true,
      };
    }
  }

  async sendTemplate(input: SendTemplateInput): Promise<SendResult> {
    try {
      const to = toWhatsAppDigits(input.to);
      const components: any[] = [];

      if (input.headerImageUrl) {
        components.push({
          type: 'header',
          parameters: [{ type: 'image', image: { link: input.headerImageUrl } }],
        });
      }

      if (input.bodyParams.length > 0) {
        components.push({
          type: 'body',
          parameters: input.bodyParams.map((text) => ({ type: 'text', text: String(text || ' ') })),
        });
      }

      const payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'template',
        template: {
          name: input.templateName,
          language: { code: input.languageCode || 'en' },
          ...(components.length > 0 ? { components } : {}),
        },
      };

      const res = await this.postJson(this.messagesEndpoint, payload);
      if (!res.ok) {
        return {
          success: false,
          error: res.data?.error?.message || `Meta Cloud API template error (${res.status})`,
          retryable: res.status >= 500 || res.status === 429,
          raw: res.data,
        };
      }

      return {
        success: true,
        providerMessageId: res.data?.messages?.[0]?.id,
        raw: res.data,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Cloud API sendTemplate error',
        retryable: true,
      };
    }
  }
}

/**
 * Verifies Meta Cloud API webhook subscription handshake (GET).
 */
export function verifyMetaWebhookChallenge(
  mode: string | undefined,
  token: string | undefined,
  challenge: string | undefined,
  expectedToken: string
): { valid: boolean; challenge?: string } {
  if (mode === 'subscribe' && token && expectedToken && token === expectedToken) {
    return { valid: true, challenge: challenge || '' };
  }
  return { valid: false };
}

/**
 * Verifies Meta Cloud API X-Hub-Signature-256 header against raw request body.
 */
export function verifyMetaWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  appSecret: string
): boolean {
  if (!appSecret) return true; // skipped only if appSecret is intentionally unset
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const provided = signatureHeader.slice(7).trim();
  const expected = crypto.createHmac('sha256', appSecret).update(rawBody, 'utf8').digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Parses a Meta WhatsApp Cloud API incoming webhook payload into normalized inbound messages.
 */
export function parseMetaWebhook(payload: any): NormalizedInboundMessage[] {
  const messages: NormalizedInboundMessage[] = [];
  if (!payload || payload.object !== 'whatsapp_business_account') return messages;

  const entries = Array.isArray(payload.entry) ? payload.entry : [];
  for (const entry of entries) {
    const changes = Array.isArray(entry.changes) ? entry.changes : [];
    for (const change of changes) {
      const value = change?.value;
      if (!value || !Array.isArray(value.messages)) continue;
      const phoneNumberId = String(value.metadata?.phone_number_id || '');
      const contacts = Array.isArray(value.contacts) ? value.contacts : [];

      for (const msg of value.messages) {
        const msgType = String(msg.type || 'text');
        const mediaObj =
          msgType === 'image'
            ? msg.image
            : msgType === 'video'
              ? msg.video
              : msgType === 'document'
                ? msg.document
                : msgType === 'audio'
                  ? msg.audio
                  : msgType === 'sticker'
                    ? msg.sticker
                    : null;

        const mediaType =
          msgType === 'image' ||
          msgType === 'video' ||
          msgType === 'document' ||
          msgType === 'audio' ||
          msgType === 'sticker'
            ? (msgType as 'image' | 'video' | 'document' | 'audio' | 'sticker')
            : undefined;

        const fileName = mediaObj?.filename ? String(mediaObj.filename) : undefined;
        const mimeType = mediaObj?.mime_type ? String(mediaObj.mime_type) : undefined;
        const mediaId = mediaObj?.id ? String(mediaObj.id) : undefined;

        let body =
          msg.text?.body ||
          msg.button?.text ||
          msg.interactive?.button_reply?.title ||
          msg.interactive?.list_reply?.title ||
          mediaObj?.caption ||
          '';

        if (!body.trim() && mediaType) {
          if (mediaType === 'image') body = '📷 Image';
          else if (mediaType === 'video') body = '🎥 Video';
          else if (mediaType === 'document') body = fileName ? `📄 ${fileName}` : '📄 Document';
          else if (mediaType === 'audio') body = '🎵 Audio message';
          else if (mediaType === 'sticker') body = 'Sticker';
        }

        if (!body.trim()) continue;

        const contact = contacts.find((c: any) => c.wa_id === msg.from);
        const fromDigits = String(msg.from || '').replace(/\D/g, '');
        if (!fromDigits) continue;

        const ts = msg.timestamp ? new Date(Number(msg.timestamp) * 1000) : new Date();

        messages.push({
          provider: 'cloud_api',
          providerMessageId: String(msg.id || `meta_${Date.now()}_${Math.random()}`),
          instanceOrPhoneId: phoneNumberId,
          fromPhone: `+${fromDigits}`,
          senderName: contact?.profile?.name || undefined,
          body: body.trim(),
          mediaId,
          mediaType,
          mimeType,
          fileName,
          timestamp: Number.isNaN(ts.getTime()) ? new Date() : ts,
          fromMe: false,
          raw: msg,
        });
      }
    }
  }

  return messages;
}

export async function downloadMetaMedia(
  mediaId: string,
  accessToken: string,
  graphVersion = process.env.META_GRAPH_API_VERSION || 'v21.0'
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  if (!mediaId || !accessToken) return null;
  try {
    const metaRes = await fetch(
      `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(mediaId)}`,
      { headers: { Authorization: `Bearer ${accessToken.trim()}` } }
    );
    if (!metaRes.ok) return null;
    const metaData: any = await metaRes.json().catch(() => null);
    if (!metaData?.url) return null;

    const binRes = await fetch(metaData.url, {
      headers: { Authorization: `Bearer ${accessToken.trim()}` },
    });
    if (!binRes.ok) return null;
    const arrBuf = await binRes.arrayBuffer();
    return {
      buffer: Buffer.from(arrBuf),
      mimeType: String(metaData.mime_type || binRes.headers.get('content-type') || 'application/octet-stream'),
    };
  } catch {
    return null;
  }
}

export interface MetaStatusUpdate {
  providerMessageId: string;
  recipientPhone: string;
  status: 'sent' | 'delivered' | 'read' | 'failed' | string;
  timestamp: Date;
  errorCode?: number;
  errorTitle?: string;
  errorDetails?: string;
  raw: any;
}

/**
 * Parses Meta WhatsApp Cloud API delivery/failure status updates (value.statuses[]).
 * Meta returns HTTP 200 synchronously on send and reports async failures (e.g. 131047, 131042, 131026) here.
 */
export function parseMetaStatusUpdates(payload: any): MetaStatusUpdate[] {
  const updates: MetaStatusUpdate[] = [];
  if (!payload || payload.object !== 'whatsapp_business_account') return updates;

  const entries = Array.isArray(payload.entry) ? payload.entry : [];
  for (const entry of entries) {
    const changes = Array.isArray(entry.changes) ? entry.changes : [];
    for (const change of changes) {
      const value = change?.value;
      if (!value || !Array.isArray(value.statuses)) continue;

      for (const st of value.statuses) {
        const providerMessageId = String(st?.id || '');
        if (!providerMessageId) continue;

        const err = Array.isArray(st?.errors) && st.errors.length > 0 ? st.errors[0] : null;
        const recipientDigits = String(st?.recipient_id || '').replace(/\D/g, '');
        const ts = st?.timestamp ? new Date(Number(st.timestamp) * 1000) : new Date();

        updates.push({
          providerMessageId,
          recipientPhone: recipientDigits ? `+${recipientDigits}` : '',
          status: String(st?.status || ''),
          timestamp: Number.isNaN(ts.getTime()) ? new Date() : ts,
          errorCode: err?.code !== undefined ? Number(err.code) : undefined,
          errorTitle: err?.title || err?.message || undefined,
          errorDetails: err?.error_data?.details || undefined,
          raw: st,
        });
      }
    }
  }

  return updates;
}
