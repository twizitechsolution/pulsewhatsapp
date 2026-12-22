import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

/**
 * Parses a 32-byte encryption key from hex string (64 chars) or UTF-8 string (32 chars).
 */
function resolveKey(rawKey?: string): Buffer {
  const keyStr = rawKey || process.env.ENCRYPTION_KEY || '';
  if (/^[0-9a-fA-F]{64}$/.test(keyStr)) {
    return Buffer.from(keyStr, 'hex');
  }
  if (keyStr.length >= 32) {
    return crypto.createHash('sha256').update(keyStr).digest();
  }
  throw new Error('ENCRYPTION_KEY must be configured (64-char hex or >=32-char string)');
}

/**
 * Encrypts a secret string using AES-256-GCM.
 * Returns base64 string formatted as: iv:authTag:ciphertext
 */
export function encryptSecret(plaintext: string, rawKey?: string): string {
  const key = resolveKey(rawKey);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts a secret encrypted with encryptSecret().
 */
export function decryptSecret(encoded: string, rawKey?: string): string {
  const parts = encoded.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted secret format');
  }
  const [ivB64, authTagB64, ciphertextB64] = parts;
  const key = resolveKey(rawKey);
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(authTagB64, 'base64');
  const ciphertext = Buffer.from(ciphertextB64, 'base64');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Generates a high-entropy API key with a readable non-secret prefix.
 */
export function generateApiKey(prefix = 'pw_live'): {
  apiKey: string;
  keyHash: string;
  keyPrefix: string;
} {
  const random = crypto.randomBytes(24).toString('base64url');
  const apiKey = `${prefix}_${random}`;
  return {
    apiKey,
    keyHash: sha256(apiKey),
    keyPrefix: apiKey.slice(0, prefix.length + 7),
  };
}

export function generateWebhookSecret(): string {
  return `whsec_${crypto.randomBytes(24).toString('hex')}`;
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

/**
 * Masks any secret for safe display in API responses and logs.
 */
export function maskSecret(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.length <= 8) return '****';
  return `${value.slice(0, 4)}...${value.slice(-4)}`;
}

/**
 * Computes HMAC-SHA256 hex digest for push webhook signing:
 * signature = HMAC_SHA256(secret, `${timestamp}.${rawBody}`)
 */
export function computeWebhookSignature(
  secret: string,
  timestamp: string,
  rawBody: string
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`, 'utf8')
    .digest('hex');
}

/**
 * Verifies an HMAC-SHA256 webhook signature using constant-time comparison.
 */
export function verifyWebhookSignature(
  secret: string,
  timestamp: string,
  rawBody: string,
  providedSignature: string,
  maxAgeSeconds = 300
): { valid: boolean; reason?: string } {
  if (!timestamp || !providedSignature) {
    return { valid: false, reason: 'Missing timestamp or signature header' };
  }

  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) {
    return { valid: false, reason: 'Invalid timestamp format' };
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - ts) > maxAgeSeconds) {
    return { valid: false, reason: 'Request timestamp expired (possible replay)' };
  }

  const expected = computeWebhookSignature(secret, timestamp, rawBody);
  const cleanProvided = providedSignature.replace(/^sha256=/i, '').trim();

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(cleanProvided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return { valid: false, reason: 'Invalid signature' };
  }

  if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) {
    return { valid: false, reason: 'Signature mismatch' };
  }

  return { valid: true };
}
