import { Router } from 'express';
import { prisma } from '@pulse/db';
import {
  parseEvolutionWebhook,
  parseMetaWebhook,
  verifyMetaWebhookChallenge,
  verifyMetaWebhookSignature,
} from '@pulse/whatsapp';
import { env, logger } from '../config/env';
import { publicRateLimiter } from '../middleware/errorHandler';
import { handleConnectionEvent, handleInboundMessage } from '../services/inbound-service';

export const webhooksRouter = Router();
webhooksRouter.use(publicRateLimiter);

// Evolution API webhook receiver
webhooksRouter.post('/evolution', async (req, res) => {
  try {
    // Optional shared secret header check when configured
    if (env.EVOLUTION_WEBHOOK_SECRET) {
      const provided = String(req.headers['x-webhook-secret'] || req.query.secret || '');
      if (provided && provided !== env.EVOLUTION_WEBHOOK_SECRET) {
        res.status(401).json({ error: 'Invalid webhook secret' });
        return;
      }
    }

    const { messages, connectionEvent } = parseEvolutionWebhook(req.body);

    if (connectionEvent) {
      await handleConnectionEvent(connectionEvent);
    }

    const results = [];
    for (const msg of messages) {
      const r = await handleInboundMessage(msg);
      results.push(r);
    }

    await prisma.eventLog.create({
      data: {
        eventType: String(req.body?.event || 'evolution_webhook'),
        source: 'evolution_webhook',
        payload: { messageCount: messages.length, hasConnectionEvent: Boolean(connectionEvent) },
      },
    }).catch(() => {});

    res.json({ received: true, processed: results.length, results });
  } catch (err: any) {
    logger.error({ err: err?.message }, 'Evolution webhook processing failed');
    res.status(200).json({ received: true, error: err?.message });
  }
});

// Meta WhatsApp Cloud API webhook verification handshake (GET)
webhooksRouter.get('/meta', (req, res) => {
  const mode = String(req.query['hub.mode'] || '');
  const token = String(req.query['hub.verify_token'] || '');
  const challenge = String(req.query['hub.challenge'] || '');

  const check = verifyMetaWebhookChallenge(mode, token, challenge, env.META_WEBHOOK_VERIFY_TOKEN);
  if (check.valid) {
    res.status(200).send(check.challenge);
    return;
  }
  res.status(403).json({ error: 'Webhook verification failed' });
});

// Meta WhatsApp Cloud API incoming messages (POST)
webhooksRouter.post('/meta', async (req, res) => {
  try {
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    const sig = String(req.headers['x-hub-signature-256'] || '');
    if (!verifyMetaWebhookSignature(rawBody, sig, env.META_APP_SECRET)) {
      res.status(401).json({ error: 'Invalid X-Hub-Signature-256' });
      return;
    }

    const messages = parseMetaWebhook(req.body);
    const results = [];
    for (const msg of messages) {
      const r = await handleInboundMessage(msg);
      results.push(r);
    }

    res.json({ received: true, processed: results.length, results });
  } catch (err: any) {
    logger.error({ err: err?.message }, 'Meta webhook processing failed');
    res.status(200).json({ received: true, error: err?.message });
  }
});
