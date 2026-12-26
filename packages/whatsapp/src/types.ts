export type ProviderName = 'evolution' | 'cloud_api';

export interface ProviderAccountConfig {
  id: string;
  name: string;
  provider: ProviderName;
  // Evolution API
  evolutionInstanceName?: string | null;
  evolutionApiUrl?: string | null;
  evolutionApiKey?: string | null;
  // Meta Cloud API
  metaPhoneNumberId?: string | null;
  metaWabaId?: string | null;
  metaAccessToken?: string | null;
  metaWebhookVerifyToken?: string | null;
  metaGraphVersion?: string;
}

export type MediaKind = 'image' | 'video' | 'document' | 'audio' | 'sticker';

export interface SendTextInput {
  to: string; // E.164 phone number
  body: string;
  mediaUrl?: string | null;
  mediaType?: MediaKind;
  fileName?: string | null;
}

export interface SendTemplateInput {
  to: string; // E.164 phone number
  templateName: string;
  languageCode: string;
  bodyParams: string[];
  headerImageUrl?: string | null;
}

export interface SendResult {
  success: boolean;
  providerMessageId?: string;
  raw?: unknown;
  error?: string;
  retryable?: boolean;
}

export interface ConnectionStatus {
  connected: boolean;
  state: 'open' | 'connecting' | 'close' | 'unknown';
  phoneNumber?: string | null;
  raw?: unknown;
}

export interface QrCodeResult {
  base64?: string | null;
  code?: string | null;
  pairingCode?: string | null;
  connected?: boolean;
  raw?: unknown;
}

export interface NormalizedInboundMessage {
  provider: ProviderName;
  providerMessageId: string;
  instanceOrPhoneId: string;
  fromPhone: string; // E.164 or raw digits
  senderName?: string;
  body: string;
  mediaUrl?: string;
  mediaId?: string;
  mediaType?: MediaKind;
  mimeType?: string;
  fileName?: string;
  timestamp: Date;
  fromMe: boolean;
  raw: unknown;
}

export interface NormalizedConnectionEvent {
  provider: ProviderName;
  instanceOrPhoneId: string;
  state: 'open' | 'connecting' | 'close';
  phoneNumber?: string;
  raw: unknown;
}

export interface NumberCheckResult {
  checked: boolean;
  exists: boolean;
  jid?: string | null;
  error?: string;
  raw?: unknown;
}

export interface WhatsAppProvider {
  readonly providerName: ProviderName;
  createInstance?(webhookUrl: string): Promise<{ created: boolean; raw?: unknown }>;
  getQrCode?(): Promise<QrCodeResult>;
  getConnectionStatus(): Promise<ConnectionStatus>;
  checkNumberExists?(phone: string): Promise<NumberCheckResult>;
  sendText(input: SendTextInput): Promise<SendResult>;
  sendTemplate?(input: SendTemplateInput): Promise<SendResult>;
  disconnect?(): Promise<boolean>;
}
