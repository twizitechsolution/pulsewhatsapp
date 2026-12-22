import type { NextFunction, Request, Response } from 'express';
import { prisma } from '@pulse/db';
import { decryptSecret, sha256, verifyWebhookSignature } from '@pulse/shared';
import { env, logger } from '../config/env';

/**
 * Authenticates push API requests from connected e-commerce sites using:
 *  - X-API-Key: site API key (matched by SHA-256 hash)
 *  - X-Timestamp: Unix epoch seconds (replay protection ±5 min)
 *  - X-Signature: HMAC-SHA256(webhookSecret, `${timestamp}.${rawBody}`)
 */
export async function requireSiteHmac(req: Request, res: Response, next: NextFunction): Promise<void> {
  const apiKey = String(req.headers['x-api-key'] || '').trim();
  const timestamp = String(req.headers['x-timestamp'] || '').trim();
  const signature = String(req.headers['x-signature'] || '').trim();

  if (!apiKey) {
    res.status(401).json({ error: 'Missing X-API-Key header' });
    return;
  }

  try {
    const keyHash = sha256(apiKey);
    const site = await prisma.site.findUnique({
      where: { apiKeyHash: keyHash },
      include: {
        accountMapping: {
          include: { whatsappAccount: true },
        },
      },
    });

    if (!site) {
      res.status(401).json({ error: 'Invalid API key' });
      return;
    }

    if (site.status !== 'active') {
      res.status(403).json({ error: 'Site is currently paused' });
      return;
    }

    const webhookSecret = decryptSecret(site.webhookSecretEnc, env.ENCRYPTION_KEY);
    const rawBody = req.rawBody ?? JSON.stringify(req.body || {});
    const check = verifyWebhookSignature(webhookSecret, timestamp, rawBody, signature, 300);

    if (!check.valid) {
      await prisma.eventLog.create({
        data: {
          siteId: site.id,
          eventType: 'hmac_verification_failed',
          source: 'push_api',
          status: 'warning',
          errorMessage: check.reason || 'Invalid signature',
        },
      }).catch(() => {});

      res.status(401).json({ error: check.reason || 'Invalid webhook signature' });
      return;
    }

    req.site = site;
    next();
  } catch (err: any) {
    logger.error({ err: err?.message }, 'Error during site HMAC verification');
    res.status(500).json({ error: 'Authentication verification failed' });
  }
}
