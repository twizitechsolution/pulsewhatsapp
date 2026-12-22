import { prisma } from '@pulse/db';
import {
  DEFAULT_HANDOFF_KEYWORDS,
  DEFAULT_OPT_OUT_KEYWORDS,
  decryptSecret,
  maskSecret,
} from '@pulse/shared';
import { env } from '../config/env';

export interface ResolvedAISettings {
  aiProvider: 'anthropic' | 'gemini';
  aiModel: string;
  anthropicApiKey: string;
  geminiApiKey: string;
  teamAlertPhone: string | null;
  optOutKeywords: string[];
  handoffKeywords: string[];
  estimatedCostEvolution: number;
  estimatedCostCloudApi: number;
}

export async function getResolvedSettings(): Promise<ResolvedAISettings> {
  const row = await prisma.appSetting.findUnique({ where: { id: 'default' } });

  const safeDecrypt = (enc?: string | null): string => {
    if (!enc) return '';
    try {
      return decryptSecret(enc, env.ENCRYPTION_KEY);
    } catch {
      return '';
    }
  };

  const aiProvider =
    (row?.aiProvider === 'gemini' || row?.aiProvider === 'anthropic'
      ? row.aiProvider
      : env.AI_PROVIDER) as 'anthropic' | 'gemini';

  const defaultModel = aiProvider === 'gemini' ? 'gemini-2.0-flash' : 'claude-3-5-haiku-latest';

  return {
    aiProvider,
    aiModel: row?.aiModel || env.AI_MODEL || defaultModel,
    anthropicApiKey: safeDecrypt(row?.anthropicApiKeyEnc) || env.ANTHROPIC_API_KEY || '',
    geminiApiKey: safeDecrypt(row?.geminiApiKeyEnc) || env.GEMINI_API_KEY || '',
    teamAlertPhone: row?.teamAlertPhone || env.TEAM_ALERT_PHONE || null,
    optOutKeywords:
      row?.optOutKeywords && row.optOutKeywords.length > 0
        ? row.optOutKeywords
        : DEFAULT_OPT_OUT_KEYWORDS,
    handoffKeywords:
      row?.handoffKeywords && row.handoffKeywords.length > 0
        ? row.handoffKeywords
        : DEFAULT_HANDOFF_KEYWORDS,
    estimatedCostEvolution: row?.estimatedCostEvolution ?? 0,
    estimatedCostCloudApi: row?.estimatedCostCloudApi ?? 0.8,
  };
}

export async function getPublicSettings() {
  const resolved = await getResolvedSettings();
  return {
    aiProvider: resolved.aiProvider,
    aiModel: resolved.aiModel,
    anthropicApiKeyMasked: maskSecret(resolved.anthropicApiKey),
    anthropicKeyConfigured: Boolean(resolved.anthropicApiKey),
    geminiApiKeyMasked: maskSecret(resolved.geminiApiKey),
    geminiKeyConfigured: Boolean(resolved.geminiApiKey),
    teamAlertPhone: resolved.teamAlertPhone,
    optOutKeywords: resolved.optOutKeywords,
    handoffKeywords: resolved.handoffKeywords,
    estimatedCostEvolution: resolved.estimatedCostEvolution,
    estimatedCostCloudApi: resolved.estimatedCostCloudApi,
  };
}
