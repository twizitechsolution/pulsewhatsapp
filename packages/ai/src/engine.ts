import { AnthropicClient } from './anthropic';
import { GeminiClient } from './gemini';
import { OpenAIClient } from './openai';
import { detectHandoffRequest, detectOptOut, validateDiscountCap } from './guardrails';
import { buildSystemPrompt, parseStructuredAIResponse } from './prompt';
import type { AIContext, AIModelConfig, AIProviderClient, AIReplyResult } from './types';

export function createAIProviderClient(config: AIModelConfig): AIProviderClient {
  if (config.provider === 'openai') {
    return new OpenAIClient(config.apiKey, config.model || 'gpt-4o-mini');
  }
  if (config.provider === 'gemini') {
    return new GeminiClient(config.apiKey, config.model || 'gemini-2.0-flash');
  }
  return new AnthropicClient(config.apiKey, config.model || 'claude-3-5-haiku-latest');
}

/**
 * Analyzes a raw pasted Knowledge Base document using the configured AI provider
 * and extracts structured fields (brandVoice, productSummary, deliveryPolicy,
 * returnPolicy, paymentPolicy, faqContent) automatically.
 */
export async function analyzeKnowledgeBaseWithAI(
  rawDocument: string,
  config: AIModelConfig
): Promise<{
  brandVoice: string;
  productSummary: string;
  deliveryPolicy: string;
  returnPolicy: string;
  paymentPolicy: string;
  faqContent: string;
}> {
  if (!config.apiKey) {
    throw new Error(
      `AI API key missing for "${config.provider}". Configure it in Settings → AI & General first.`
    );
  }

  const client = createAIProviderClient(config);
function toReadableText(value: unknown, indent = ''): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'object' && item !== null) {
          const obj = item as Record<string, unknown>;
          if (obj.question && obj.answer) {
            return `Q: ${toReadableText(obj.question)}\nA: ${toReadableText(obj.answer)}`;
          }
          if (obj.q && obj.a) {
            return `Q: ${toReadableText(obj.q)}\nA: ${toReadableText(obj.a)}`;
          }
          return toReadableText(obj, `${indent}  `);
        }
        return `${indent}• ${toReadableText(item)}`;
      })
      .filter(Boolean)
      .join('\n\n');
  }
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => {
        const label = k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
        const text = toReadableText(v, `${indent}  `);
        return text.includes('\n') ? `${indent}${label}:\n${text}` : `${indent}• ${label}: ${text}`;
      })
      .filter(Boolean)
      .join('\n');
  }
  return String(value);
}

  const systemPrompt = `You are a senior knowledge-base architect. Carefully read the FULL business document below and extract COMPREHENSIVE, DETAILED, accurate facts into STRICT JSON ONLY (no markdown fences, no commentary). Preserve exact numbers, amounts, timelines, URLs, step-by-step instructions, limits, rules, and objection replies. Do NOT over-summarize into 1-2 lines. Never invent facts not in the document.

CRITICAL: Every single JSON field value MUST be a plain text string using "\\n" newlines and "•" bullet points. Do NOT return nested objects or arrays.

Required JSON format:
{
  "brandVoice": "Plain text string: persona, warmth, conversational tone, language matching (English/Hindi/Hinglish), formatting rules, and strict honesty/safety guardrails",
  "productSummary": "Plain text string: complete catalog of products/plans with exact prices, durations, rules, prerequisites, and rewards/subsidies",
  "deliveryPolicy": "Plain text string: complete withdrawal/delivery timelines (hours, min/max, fees, daily limits, processing time, VIP unlock rules, bank binding)",
  "returnPolicy": "Plain text string: refund, cancellation, pending/expired order rules, duplicate payment & failed payment handling",
  "paymentPolicy": "Plain text string: all payment channels, presets, auto-verification, anti-spam limits, fees, and step-by-step payment guidance",
  "faqContent": "Plain text string: top 12-15 most important Q&As (Q: ...\\nA: ...), troubleshooting steps, and warm objection-handling replies"
}`;

  const result = await client.generateReply(systemPrompt, rawDocument.slice(0, 48000), [], {
    maxTokens: 2000,
  });
  const cleaned = result.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const parsed = JSON.parse(cleaned);
  return {
    brandVoice: toReadableText(parsed.brandVoice),
    productSummary: toReadableText(parsed.productSummary),
    deliveryPolicy: toReadableText(parsed.deliveryPolicy),
    returnPolicy: toReadableText(parsed.returnPolicy),
    paymentPolicy: toReadableText(parsed.paymentPolicy),
    faqContent: toReadableText(parsed.faqContent),
  };
}

/**
 * Orchestrates the full AI reply pipeline:
 * 1. Opt-out keyword check (instant stop)
 * 2. Rule-based human handoff check (explicit human request / complaint / anger)
 * 3. Grounded LLM call (Anthropic Claude Haiku/Sonnet or Google Gemini Flash)
 * 4. Post-validation: confidence threshold & hard discount cap enforcement
 */
export async function generateAIConversationReply(
  ctx: AIContext,
  config: AIModelConfig
): Promise<AIReplyResult> {
  const startedAt = Date.now();
  const systemPrompt = buildSystemPrompt(ctx);

  // 1. Instant opt-out detection
  const optOut = detectOptOut(ctx.latestCustomerMessage, ctx.optOutKeywords);
  if (optOut.isOptOut) {
    return {
      action: 'opt_out',
      replyText:
        "You've been unsubscribed from WhatsApp updates for this store. You won't receive any further messages from us.",
      confidence: 1.0,
      shouldHandoff: false,
      optOutKeyword: optOut.keyword,
      provider: 'rules',
      model: 'opt-out-detector',
      systemPrompt,
      latencyMs: Date.now() - startedAt,
    };
  }

  // 2. Explicit handoff / complaint rule check
  const handoffCheck = detectHandoffRequest(ctx.latestCustomerMessage, ctx.handoffKeywords);
  if (handoffCheck.shouldHandoff) {
    return {
      action: 'handoff',
      replyText:
        "I understand — I'm connecting you with our team right away. A team member will reply to you here shortly!",
      confidence: 1.0,
      shouldHandoff: true,
      handoffReason: handoffCheck.reason,
      handoffTriggerType: handoffCheck.triggerType,
      provider: 'rules',
      model: 'handoff-detector',
      systemPrompt,
      latencyMs: Date.now() - startedAt,
    };
  }

  // 3. Call configured LLM provider (if API key is configured)
  if (!config.apiKey) {
    return {
      action: 'handoff',
      replyText:
        "Thanks for your message! I'll check with our team and get back to you here shortly.",
      confidence: 0,
      shouldHandoff: true,
      handoffReason: `AI API key missing for provider "${config.provider}". Set ${
        config.provider === 'openai'
          ? 'OPENAI_API_KEY'
          : config.provider === 'gemini'
            ? 'GEMINI_API_KEY'
            : 'ANTHROPIC_API_KEY'
      } in .env or Admin Settings.`,
      handoffTriggerType: 'unknown_info',
      provider: config.provider,
      model: config.model,
      systemPrompt,
      latencyMs: Date.now() - startedAt,
      error: 'API key not configured',
    };
  }

  try {
    const client = createAIProviderClient(config);
    const llmResult = await client.generateReply(systemPrompt, ctx.latestCustomerMessage, ctx.history);
    const parsed = parseStructuredAIResponse(llmResult.text);

    // 4a. Low confidence -> hand off to human
    if (parsed.confidence < 0.65 || parsed.shouldHandoff) {
      return {
        action: 'handoff',
        replyText:
          parsed.reply ||
          "Let me check that with our team — someone will get back to you here shortly!",
        confidence: parsed.confidence,
        shouldHandoff: true,
        handoffReason:
          parsed.handoffReason ||
          (parsed.confidence < 0.65
            ? `Low AI confidence (${parsed.confidence.toFixed(2)})`
            : 'AI requested human handoff'),
        handoffTriggerType: parsed.confidence < 0.65 ? 'low_confidence' : 'unknown_info',
        offeredDiscountPercent: parsed.offeredDiscountPercent,
        provider: config.provider,
        model: config.model,
        systemPrompt,
        inputTokens: llmResult.inputTokens,
        outputTokens: llmResult.outputTokens,
        latencyMs: Date.now() - startedAt,
        raw: llmResult.raw,
      };
    }

    // 4b. Discount cap enforcement
    const capCheck = validateDiscountCap(parsed.reply, ctx.maxDiscountPercent);
    if (!capCheck.allowed) {
      return {
        action: 'handoff',
        replyText: capCheck.sanitizedReply,
        confidence: parsed.confidence,
        shouldHandoff: true,
        handoffReason: `AI attempted to offer ${capCheck.offeredPercent}% discount, exceeding site cap of ${ctx.maxDiscountPercent}%`,
        handoffTriggerType: 'unknown_info',
        offeredDiscountPercent: capCheck.offeredPercent,
        provider: config.provider,
        model: config.model,
        systemPrompt,
        inputTokens: llmResult.inputTokens,
        outputTokens: llmResult.outputTokens,
        latencyMs: Date.now() - startedAt,
        raw: llmResult.raw,
      };
    }

    return {
      action: 'reply',
      replyText: parsed.reply,
      confidence: parsed.confidence,
      shouldHandoff: false,
      offeredDiscountPercent: parsed.offeredDiscountPercent ?? capCheck.offeredPercent,
      provider: config.provider,
      model: config.model,
      systemPrompt,
      inputTokens: llmResult.inputTokens,
      outputTokens: llmResult.outputTokens,
      latencyMs: Date.now() - startedAt,
      raw: llmResult.raw,
    };
  } catch (err: any) {
    return {
      action: 'handoff',
      replyText:
        "Thanks for reaching out! I'll check with our team and get back to you right away.",
      confidence: 0,
      shouldHandoff: true,
      handoffReason: `AI provider error: ${err?.message || 'Unknown error'}`,
      handoffTriggerType: 'unknown_info',
      provider: config.provider,
      model: config.model,
      systemPrompt,
      latencyMs: Date.now() - startedAt,
      error: err?.message || 'Unknown LLM error',
    };
  }
}
