import { describe, expect, it } from 'vitest';
import {
  buildSystemPrompt,
  detectHandoffRequest,
  detectOptOut,
  parseStructuredAIResponse,
  validateDiscountCap,
} from './index';

describe('AI guardrails', () => {
  it('detects opt-out keywords in English, Hinglish, and Hindi', () => {
    expect(detectOptOut('STOP').isOptOut).toBe(true);
    expect(detectOptOut('please unsubscribe me').isOptOut).toBe(true);
    expect(detectOptOut('band karo messages').isOptOut).toBe(true);
    expect(detectOptOut('बंद करो').isOptOut).toBe(true);
    // Word boundary protection: no false positive on normal words
    expect(detectOptOut('I am unstoppable about shopping!').isOptOut).toBe(false);
    expect(detectOptOut('Is COD available?').isOptOut).toBe(false);
  });

  it('triggers human handoff on explicit human request or complaint', () => {
    expect(detectHandoffRequest('Can I talk to a human please?').shouldHandoff).toBe(true);
    expect(detectHandoffRequest('Worst service, I want a refund').shouldHandoff).toBe(true);
    expect(detectHandoffRequest('kisi se baat karwa do').shouldHandoff).toBe(true);
    expect(detectHandoffRequest('How long does shipping take?').shouldHandoff).toBe(false);
  });

  it('enforces hard discount cap', () => {
    expect(validateDiscountCap('I can offer you 5% off today!', 10).allowed).toBe(true);
    const blocked = validateDiscountCap('Special deal: take 25% off right now!', 10);
    expect(blocked.allowed).toBe(false);
    expect(blocked.offeredPercent).toBe(25);
  });
});

describe('prompt builder & parser', () => {
  it('includes site voice, policies, cart items, and discount limit', () => {
    const prompt = buildSystemPrompt({
      siteName: 'Kala Cotton',
      brandVoice: 'Warm and friendly',
      productSummary: 'Cotton kurtas',
      deliveryPolicy: '3-5 days India',
      returnPolicy: '7-day exchange',
      paymentPolicy: 'UPI and COD',
      faqContent: 'Q: COD? A: Yes.',
      customerName: 'Meera',
      cartTotal: 1999,
      currency: 'INR',
      recoveryUrl: 'https://kalacotton.in/cart/abc',
      cartItems: [{ name: 'Indigo Kurta', quantity: 1, price: 1999 }],
      maxDiscountPercent: 10,
      allowFreeDelivery: true,
      history: [],
      latestCustomerMessage: 'Is COD available?',
      optOutKeywords: ['stop'],
      handoffKeywords: ['human'],
    });
    expect(prompt).toContain('Kala Cotton');
    expect(prompt).toContain('Indigo Kurta');
    expect(prompt).toContain('at most 10% discount');
    expect(prompt).toContain('warm conversational Hinglish');
  });

  it('parses structured JSON reply and handles fenced JSON', () => {
    const parsed = parseStructuredAIResponse('```json\n{"reply":"Yes, COD is available!","confidence":0.92,"should_handoff":false}\n```');
    expect(parsed.reply).toBe('Yes, COD is available!');
    expect(parsed.confidence).toBe(0.92);
    expect(parsed.shouldHandoff).toBe(false);
  });
});
