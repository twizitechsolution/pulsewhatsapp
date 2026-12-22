import { describe, expect, it } from 'vitest';
import {
  adjustToAllowedSendingTime,
  computeWebhookSignature,
  decryptSecret,
  encryptSecret,
  isWithinSendingHours,
  maskSecret,
  normalizePhone,
  pickVariant,
  renderTemplate,
  verifyWebhookSignature,
} from './index';

describe('normalizePhone', () => {
  it('normalizes 10-digit Indian mobile numbers with +91 default', () => {
    expect(normalizePhone('9876543210')).toEqual({
      valid: true,
      e164: '+919876543210',
      digits: '919876543210',
    });
  });

  it('strips trunk 0 from 11-digit Indian number', () => {
    expect(normalizePhone('09876543210').e164).toBe('+919876543210');
  });

  it('handles WhatsApp JID suffix and spaces', () => {
    expect(normalizePhone('919876543210@s.whatsapp.net').e164).toBe('+919876543210');
    expect(normalizePhone('+91 98765 43210').e164).toBe('+919876543210');
  });

  it('preserves valid international numbers', () => {
    expect(normalizePhone('+14155552671').e164).toBe('+14155552671');
  });

  it('rejects invalid Indian numbers and junk', () => {
    expect(normalizePhone('12345').valid).toBe(false);
    expect(normalizePhone('5876543210').valid).toBe(false);
    expect(normalizePhone('0000000000').valid).toBe(false);
    expect(normalizePhone('').valid).toBe(false);
  });
});

describe('crypto utilities', () => {
  const key = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  it('encrypts and decrypts secrets cleanly with AES-256-GCM', () => {
    const plain = 'whsec_super_secret_value_12345';
    const enc = encryptSecret(plain, key);
    expect(enc).not.toContain(plain);
    expect(decryptSecret(enc, key)).toBe(plain);
  });

  it('masks secrets safely', () => {
    expect(maskSecret('pw_live_1234567890abcd')).toBe('pw_l...abcd');
    expect(maskSecret('short')).toBe('****');
  });

  it('verifies valid HMAC webhook signature and rejects tampered or replayed ones', () => {
    const secret = 'whsec_test_secret';
    const ts = String(Math.floor(Date.now() / 1000));
    const body = JSON.stringify({ externalCartId: 'cart_1', total: 1500 });
    const sig = computeWebhookSignature(secret, ts, body);

    expect(verifyWebhookSignature(secret, ts, body, sig)).toEqual({ valid: true });
    expect(verifyWebhookSignature(secret, ts, body + ' ', sig).valid).toBe(false);
    expect(verifyWebhookSignature(secret, ts, body, 'deadbeef').valid).toBe(false);

    const oldTs = String(Math.floor(Date.now() / 1000) - 600);
    const oldSig = computeWebhookSignature(secret, oldTs, body);
    expect(verifyWebhookSignature(secret, oldTs, body, oldSig).valid).toBe(false);
  });
});

describe('sending hours & templates', () => {
  it('detects IST daytime vs night correctly', () => {
    // 2026-01-15T05:00:00Z = 10:30 AM IST
    const daytime = new Date('2026-01-15T05:00:00Z');
    // 2026-01-15T18:30:00Z = 12:00 AM IST
    const night = new Date('2026-01-15T18:30:00Z');
    const win = { startHour: 9, endHour: 21, timezone: 'Asia/Kolkata' };

    expect(isWithinSendingHours(daytime, win)).toBe(true);
    expect(isWithinSendingHours(night, win)).toBe(false);

    const adjusted = adjustToAllowedSendingTime(night, win);
    expect(adjusted.getTime()).toBeGreaterThan(night.getTime());
    expect(isWithinSendingHours(adjusted, win)).toBe(true);
  });

  it('renders template variables and picks variants', () => {
    const text = renderTemplate('Hi {{first_name}}, {{product_name}} costs {{cart_total}}! Code: {{discount_code}}', {
      customer_name: 'Aarav Sharma',
      product_name: 'Cotton Kurta',
      cart_total: 1499,
      currency: 'INR',
      discount_code: 'SAVE5',
    });
    expect(text).toContain('Hi Aarav');
    expect(text).toContain('Cotton Kurta');
    expect(text).toContain('₹1,499');
    expect(text).toContain('SAVE5');

    expect(pickVariant(['A', 'B', 'C'], 1)).toBe('B');
  });
});
