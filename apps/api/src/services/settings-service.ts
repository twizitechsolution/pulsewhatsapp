import { prisma } from '@pulse/db';
import {
  DEFAULT_HANDOFF_KEYWORDS,
  DEFAULT_OPT_OUT_KEYWORDS,
  decryptSecret,
  maskSecret,
} from '@pulse/shared';
import { env } from '../config/env';

export interface ResolvedAISettings {
  aiProvider: 'openai' | 'anthropic' | 'gemini';
  aiModel: string;
  openaiApiKey: string;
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
    (row?.aiProvider === 'openai' || row?.aiProvider === 'gemini' || row?.aiProvider === 'anthropic'
      ? row.aiProvider
      : env.AI_PROVIDER) as 'openai' | 'anthropic' | 'gemini';

  const defaultModel =
    aiProvider === 'openai'
      ? 'gpt-4o-mini'
      : aiProvider === 'gemini'
        ? 'gemini-2.0-flash'
        : 'claude-3-5-haiku-latest';

  return {
    aiProvider,
    aiModel: row?.aiModel || env.AI_MODEL || defaultModel,
    openaiApiKey: safeDecrypt(row?.openaiApiKeyEnc) || env.OPENAI_API_KEY || '',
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
    openaiApiKeyMasked: maskSecret(resolved.openaiApiKey),
    openaiKeyConfigured: Boolean(resolved.openaiApiKey),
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
