import { DEFAULT_HANDOFF_KEYWORDS, DEFAULT_OPT_OUT_KEYWORDS } from '@pulse/shared';

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Checks whether an incoming customer message matches any configured opt-out keyword.
 * Uses word-boundary matching for short ASCII keywords to avoid false positives
 * (e.g. "stopping by" or "unstoppable"), while supporting exact substring match for
 * multi-word phrases and non-Latin scripts (Hindi/Devanagari).
 */
export function detectOptOut(
  message: string,
  customKeywords: string[] = []
): { isOptOut: boolean; keyword?: string } {
  const normalized = normalizeText(message);
  if (!normalized) return { isOptOut: false };

  const keywords = customKeywords.length > 0 ? customKeywords : DEFAULT_OPT_OUT_KEYWORDS;
  for (const rawKw of keywords) {
    const kw = normalizeText(rawKw);
    if (!kw) continue;

    // Exact match
    if (normalized === kw) {
      return { isOptOut: true, keyword: rawKw };
    }

    // Multi-word or non-ASCII phrase
    if (kw.includes(' ') || /[^\x00-\x7F]/.test(kw)) {
      if (normalized.includes(kw)) {
        return { isOptOut: true, keyword: rawKw };
      }
      continue;
    }

    // Single ASCII word: match on word boundary
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    if (regex.test(normalized)) {
      return { isOptOut: true, keyword: rawKw };
    }
  }

  return { isOptOut: false };
}

/**
 * Rule-based handoff pre-check for explicit human requests, complaints, and anger.
 */
export function detectHandoffRequest(
  message: string,
  customKeywords: string[] = []
): { shouldHandoff: boolean; reason?: string; triggerType?: 'keyword' | 'complaint' | 'customer_request' } {
  const normalized = normalizeText(message);
  if (!normalized) return { shouldHandoff: false };

  const humanRequestPhrases = [
    'talk to a human',
    'speak to a human',
    'talk to human',
    'real person',
    'customer care',
    'customer support',
    'call me',
    'kisi se baat',
    'insaan se baat',
    'connect to agent',
    'human agent',
    'live agent',
    'talk to manager',
    'talk to someone',
    'speak to someone',
  ];

  for (const phrase of humanRequestPhrases) {
    if (normalized.includes(phrase)) {
      return {
        shouldHandoff: true,
        reason: `Customer explicitly asked for a human (${phrase})`,
        triggerType: 'customer_request',
      };
    }
  }

  const keywords = customKeywords.length > 0 ? customKeywords : DEFAULT_HANDOFF_KEYWORDS;
  for (const rawKw of keywords) {
    const kw = normalizeText(rawKw);
    if (!kw) continue;
    if (kw.includes(' ') || /[^\x00-\x7F]/.test(kw)) {
      if (normalized.includes(kw)) {
        const isComplaint = /refund|fraud|scam|cheat|worst|terrible|angry|complaint/.test(kw);
        return {
          shouldHandoff: true,
          reason: `Matched handoff keyword: "${rawKw}"`,
          triggerType: isComplaint ? 'complaint' : 'keyword',
        };
      }
      continue;
    }

    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    if (regex.test(normalized)) {
      const isComplaint = /refund|fraud|scam|cheat|worst|terrible|angry|complaint/.test(kw);
      return {
        shouldHandoff: true,
        reason: `Matched handoff keyword: "${rawKw}"`,
        triggerType: isComplaint ? 'complaint' : 'keyword',
      };
    }
  }

  return { shouldHandoff: false };
}

/**
 * Extracts any percentage discount mentioned in an AI reply and validates
 * it does not exceed the site's configured maxDiscountPercent.
 */
export function validateDiscountCap(
  replyText: string,
  maxDiscountPercent: number
): { allowed: boolean; offeredPercent: number | null; sanitizedReply: string } {
  const matches = [...replyText.matchAll(/(\d+(?:\.\d+)?)\s*%\s*(?:off|discount)?/gi)];
  if (matches.length === 0) {
    return { allowed: true, offeredPercent: null, sanitizedReply: replyText };
  }

  let maxFound = 0;
  for (const m of matches) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > maxFound) {
      maxFound = val;
    }
  }

  if (maxFound > maxDiscountPercent) {
    return {
      allowed: false,
      offeredPercent: maxFound,
      sanitizedReply:
        "I'll check with our team on the best offer available for your order and get right back to you!",
    };
  }

  return { allowed: true, offeredPercent: maxFound, sanitizedReply: replyText };
}
