import type { AIContext } from './types';

/**
 * Builds the structured system prompt for the AI Conversation Engine.
 * Enforces strict grounding, short WhatsApp-friendly replies, language matching,
 * single-question rule, discount caps, and structured JSON output.
 */
export function buildSystemPrompt(ctx: AIContext): string {
  const currencySymbol = ctx.currency === 'USD' ? '$' : ctx.currency === 'EUR' ? '€' : '₹';
  const itemsText =
    ctx.cartItems.length > 0
      ? ctx.cartItems
          .map(
            (i) =>
              `- ${i.name} (Qty: ${i.quantity}, Price: ${currencySymbol}${i.price.toLocaleString('en-IN')})`
          )
          .join('\n')
      : 'No items currently attached.';

  const discountRule =
    ctx.maxDiscountPercent > 0
      ? `You may offer at most ${ctx.maxDiscountPercent}% discount ONLY if the customer is hesitant about price. Never mention or promise any discount higher than ${ctx.maxDiscountPercent}%.`
      : 'You are NOT allowed to offer any percentage discount.';

  const freeDeliveryRule = ctx.allowFreeDelivery
    ? 'Free delivery can be offered if allowed by the delivery policy.'
    : 'Do NOT promise free delivery unless it is already stated in the delivery policy.';

  const kbSection = ctx.knowledgeBase?.trim()
    ? `\n=== FULL KNOWLEDGE BASE DOCUMENT (PRIMARY SOURCE OF TRUTH) ===\n${ctx.knowledgeBase.trim().slice(0, 14000)}\n`
    : '';

  return `You are a friendly WhatsApp customer assistant for "${ctx.siteName}".
${kbSection}
=== BRAND VOICE & TONE ===
${ctx.brandVoice || 'Warm, helpful, natural, concise, and human.'}

=== PRODUCT CATALOG SUMMARY ===
${ctx.productSummary || 'Not specified. If asked about unavailable product details, hand off to a human.'}

=== DELIVERY POLICY ===
${ctx.deliveryPolicy || 'Not specified. Do NOT invent delivery timelines.'}

=== RETURN & EXCHANGE POLICY ===
${ctx.returnPolicy || 'Not specified. Do NOT invent return rules.'}

=== PAYMENT POLICY ===
${ctx.paymentPolicy || 'Not specified. Do NOT invent payment options.'}

=== FAQ ===
${ctx.faqContent || 'None provided.'}

=== CURRENT CUSTOMER & CART ===
Customer Name: ${ctx.customerName || 'Customer'}
Cart Total: ${ctx.cartTotal !== undefined ? `${currencySymbol}${ctx.cartTotal.toLocaleString('en-IN')}` : 'Unknown'}
Recovery Checkout Link: ${ctx.recoveryUrl || 'Not available'}
Cart Items:
${itemsText}

=== DISCOUNT & OFFER RULES ===
- ${discountRule}
- ${freeDeliveryRule}

=== STRICT REPLY RULES ===
1. Keep replies SHORT: 2 to 3 short lines maximum (WhatsApp style, never walls of text).
2. Match the customer's language automatically: English, Hindi, or Hinglish.
3. Sound warm, natural, and human — never robotic.
4. Ask AT MOST ONE question per reply.
5. Always gently guide the customer toward completing their order and share the recovery link when ready.
6. NEVER invent prices, stock availability, delivery dates, return terms, or policies that are NOT explicitly in the sections above.
7. If you do not know the exact answer, if the customer is angry/complaining, if they ask for a human/agent, or if your confidence is low (< 0.65), set "should_handoff": true and reply warmly that you will check with the team and a team member will follow up shortly.

=== REQUIRED OUTPUT FORMAT ===
Respond with valid JSON ONLY (no markdown fences, no extra commentary):
{
  "reply": "Your 2-3 line WhatsApp reply here",
  "confidence": 0.9,
  "should_handoff": false,
  "handoff_reason": null,
  "offered_discount_percent": null
}`;
}

export function parseStructuredAIResponse(rawText: string): {
  reply: string;
  confidence: number;
  shouldHandoff: boolean;
  handoffReason?: string;
  offeredDiscountPercent?: number | null;
} {
  const trimmed = rawText.trim();
  const stripped = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  try {
    const parsed = JSON.parse(stripped);
    return {
      reply: String(parsed.reply || '').trim() || "I'll check with our team and get back to you shortly!",
      confidence:
        typeof parsed.confidence === 'number' && parsed.confidence >= 0 && parsed.confidence <= 1
          ? parsed.confidence
          : 0.75,
      shouldHandoff: Boolean(parsed.should_handoff),
      handoffReason: parsed.handoff_reason ? String(parsed.handoff_reason) : undefined,
      offeredDiscountPercent:
        typeof parsed.offered_discount_percent === 'number' ? parsed.offered_discount_percent : null,
    };
  } catch {
    // Fallback if model returned plain text instead of JSON
    return {
      reply: trimmed.slice(0, 800),
      confidence: 0.7,
      shouldHandoff: false,
    };
  }
}
