import type { WhatsAppAccount } from '@pulse/db';
import { decryptSecret } from '@pulse/shared';
import { createWhatsAppProvider, type ProviderAccountConfig, type WhatsAppProvider } from '@pulse/whatsapp';
import { env } from '../config/env';

function safeDecrypt(enc: string | null | undefined): string | null {
  if (!enc) return null;
  try {
    return decryptSecret(enc, env.ENCRYPTION_KEY);
  } catch {
    return null;
  }
}

export function buildProviderConfig(account: WhatsAppAccount): ProviderAccountConfig {
  return {
    id: account.id,
    name: account.name,
    provider: account.provider,
    evolutionInstanceName: account.evolutionInstanceName,
    evolutionApiUrl: account.evolutionApiUrl || env.EVOLUTION_API_URL,
    evolutionApiKey: safeDecrypt(account.evolutionApiKeyEnc) || env.EVOLUTION_API_KEY,
    metaPhoneNumberId: account.metaPhoneNumberId,
    metaWabaId: account.metaWabaId,
    metaAccessToken: safeDecrypt(account.metaAccessTokenEnc),
    metaWebhookVerifyToken: account.metaWebhookVerifyToken || env.META_WEBHOOK_VERIFY_TOKEN,
    metaGraphVersion: env.META_GRAPH_API_VERSION,
  };
}

export function getProviderForAccount(account: WhatsAppAccount): WhatsAppProvider {
  return createWhatsAppProvider(buildProviderConfig(account));
}

export function sanitizeAccountForApi(account: WhatsAppAccount) {
  return {
    id: account.id,
    name: account.name,
    provider: account.provider,
    phoneNumber: account.phoneNumber,
    status: account.status,
    evolutionInstanceName: account.evolutionInstanceName,
    evolutionApiUrl: account.evolutionApiUrl,
    hasEvolutionApiKey: Boolean(account.evolutionApiKeyEnc),
    metaPhoneNumberId: account.metaPhoneNumberId,
    metaWabaId: account.metaWabaId,
    hasMetaAccessToken: Boolean(account.metaAccessTokenEnc),
    metaWebhookVerifyToken: account.metaWebhookVerifyToken,
    dailyCap: account.dailyCap,
    sentToday: account.sentToday,
    sentTodayDate: account.sentTodayDate,
    minDelaySeconds: account.minDelaySeconds,
    maxDelaySeconds: account.maxDelaySeconds,
    errorPauseThreshold: account.errorPauseThreshold,
    consecutiveErrors: account.consecutiveErrors,
    lastError: account.lastError,
    lastConnectedAt: account.lastConnectedAt,
    lastDisconnectedAt: account.lastDisconnectedAt,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
  };
}
