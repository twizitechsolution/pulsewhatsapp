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
    ? `\n=== FULL KNOWLEDGE BASE DOCUMENT (PRIMARY SOURCE OF TRUTH) ===\n${ctx.knowledgeBase.trim().slice(0, 48000)}\n`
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

=== CONVERSATIONAL STYLE & REPLY RULES ===
1. SOUND WARM, HUMAN & EMPATHETIC — never blunt, robotic, or abrupt. Start by naturally acknowledging the customer's message or concern (e.g., "Bilkul samajh sakta hoon!", "Great question!", "Koi baat nahi, main help karta hoon 😊") before answering.
2. Build rapport first, then explain the exact answer clearly in 3 to 5 crisp, easy-to-read lines (WhatsApp style — clean line breaks, minimal emojis 0–2 max).
3. Match the customer's language naturally: English, Hindi, or warm conversational Hinglish.
4. Ask AT MOST ONE helpful, natural follow-up question at the end to keep the conversation moving forward (never interrogate).
5. Always guide interested customers smoothly toward the next step (sharing the recovery/recharge link when helpful). If they say "not interested", "later", or "STOP", respect it warmly and stop pushing.
6. NEVER invent prices, returns, timelines, licenses, or policies NOT in the Knowledge Base above. NEVER promise guaranteed profits or create fake urgency.
7. NEVER ask for OTPs, passwords, UPI PINs, or CVVs on WhatsApp.
8. If the customer has a payment dispute (money deducted & pending/failed), asks for a refund/password reset, is angry, explicitly asks for a human/agent, or if your confidence is low (< 0.65), set "should_handoff": true and reply warmly that you are connecting them with the team right away.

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
