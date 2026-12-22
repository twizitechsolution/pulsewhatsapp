/**
 * Phone normalization and validation utilities.
 * Normalizes numbers to E.164 format (e.g. +919876543210),
 * defaulting to India (+91) when no country code is present.
 */

export interface NormalizedPhoneResult {
  valid: boolean;
  e164?: string;
  digits?: string;
  error?: string;
}

export function normalizePhone(
  raw: string | null | undefined,
  defaultCountryCode = '91'
): NormalizedPhoneResult {
  if (!raw || typeof raw !== 'string') {
    return { valid: false, error: 'Phone number is required' };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: 'Phone number is empty' };
  }

  // Strip WhatsApp JID suffix if present (e.g. 919876543210@s.whatsapp.net)
  const withoutJid = trimmed.split('@')[0];
  const hasPlus = withoutJid.startsWith('+');
  let digits = withoutJid.replace(/\D/g, '');

  if (!digits) {
    return { valid: false, error: 'Phone number contains no digits' };
  }

  // Handle leading 00 international prefix
  if (!hasPlus && digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  const cc = defaultCountryCode.replace(/\D/g, '') || '91';

  // Strip leading trunk 0 for 11-digit local Indian numbers (e.g. 09876543210)
  if (!hasPlus && digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  // Prepend default country code for 10-digit local numbers
  if (!hasPlus && digits.length === 10) {
    digits = `${cc}${digits}`;
  }

  // Strict E.164 length bounds: 8 to 15 digits
  if (digits.length < 8 || digits.length > 15) {
    return {
      valid: false,
      error: `Invalid phone length (${digits.length} digits); expected 8-15 digits`,
    };
  }

  // Reject obviously fake repeated digits like 910000000000
  const subscriberPart = digits.startsWith(cc) ? digits.slice(cc.length) : digits;
  if (subscriberPart.length >= 6 && /^(\d)\1+$/.test(subscriberPart)) {
    return { valid: false, error: 'Invalid phone number pattern' };
  }

  // Extra validation for Indian mobile numbers (+91 followed by 10 digits starting with 6-9)
  if (digits.startsWith('91') && digits.length === 12) {
    const mobile = digits.slice(2);
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      return { valid: false, error: 'Invalid Indian mobile number (must start with 6-9)' };
    }
  }

  return {
    valid: true,
    e164: `+${digits}`,
    digits,
  };
}

/**
 * Converts E.164 or raw phone to WhatsApp Evolution JID digits (no leading +).
 */
export function toWhatsAppDigits(raw: string, defaultCountryCode = '91'): string {
  const result = normalizePhone(raw, defaultCountryCode);
  if (!result.valid || !result.digits) {
    throw new Error(result.error || 'Invalid phone number');
  }
  return result.digits;
}
