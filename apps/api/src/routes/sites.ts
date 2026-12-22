import { Router } from 'express';
import { prisma } from '@pulse/db';
import {
  DEFAULT_PULL_FIELD_MAPPING,
  DEFAULT_SEQUENCE_STEPS,
  createSiteSchema,
  encryptSecret,
  generateApiKey,
  generateWebhookSecret,
  normalizePhone,
  testMessageSchema,
  updateSiteSchema,
} from '@pulse/shared';
import { env } from '../config/env';
import { requireAuth, requireRole } from '../middleware/auth';
import { analyzeKnowledgeBaseWithAI } from '@pulse/ai';
import { getProviderForAccount } from '../services/account-service';
import { pullSiteCarts } from '../services/pull-sync-service';
import { getResolvedSettings } from '../services/settings-service';

export const sitesRouter = Router();
sitesRouter.use(requireAuth);

function formatSite(site: any) {
  return {
    id: site.id,
    name: site.name,
    domain: site.domain,
    status: site.status,
    integrationMode: site.integrationMode,
    apiKeyPrefix: site.apiKeyPrefix,
    abandonmentMinutes: site.abandonmentMinutes,
    allowedStartHour: site.allowedStartHour,
    allowedEndHour: site.allowedEndHour,
    timezone: site.timezone,
    defaultCountryCode: site.defaultCountryCode,
    maxDiscountPercent: site.maxDiscountPercent,
    allowFreeDelivery: site.allowFreeDelivery,
    sandboxMode: site.sandboxMode,
    sandboxTestPhone: site.sandboxTestPhone,
    pullApiUrl: site.pullApiUrl,
    hasPullAuthHeader: Boolean(site.pullAuthHeaderEnc),
    pullIntervalMinutes: site.pullIntervalMinutes,
    pullFieldMapping: site.pullFieldMapping || DEFAULT_PULL_FIELD_MAPPING,
    lastPulledAt: site.lastPulledAt,
    knowledgeBase: site.knowledgeBase || '',
    brandVoice: site.brandVoice,
    productSummary: site.productSummary,
    deliveryPolicy: site.deliveryPolicy,
    returnPolicy: site.returnPolicy,
    paymentPolicy: site.paymentPolicy,
    faqContent: site.faqContent,
    whatsappAccountId: site.accountMapping?.whatsappAccountId || null,
    whatsappAccount: site.accountMapping?.whatsappAccount
      ? {
          id: site.accountMapping.whatsappAccount.id,
          name: site.accountMapping.whatsappAccount.name,
          provider: site.accountMapping.whatsappAccount.provider,
          status: site.accountMapping.whatsappAccount.status,
          phoneNumber: site.accountMapping.whatsappAccount.phoneNumber,
        }
      : null,
    createdAt: site.createdAt,
    updatedAt: site.updatedAt,
  };
}

sitesRouter.get('/', async (_req, res, next) => {
  try {
    const sites = await prisma.site.findMany({
      include: {
        accountMapping: { include: { whatsappAccount: true } },
        _count: { select: { carts: true, conversations: true, optOuts: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      sites: sites.map((s) => ({ ...formatSite(s), counts: s._count })),
    });
  } catch (err) {
    next(err);
  }
});

sitesRouter.get('/:id', async (req, res, next) => {
  try {
    const site = await prisma.site.findUnique({
      where: { id: req.params.id },
      include: { accountMapping: { include: { whatsappAccount: true } } },
    });
    if (!site) {
      res.status(404).json({ error: 'Site not found' });
      return;
    }
    res.json({ site: formatSite(site) });
  } catch (err) {
    next(err);
  }
});

sitesRouter.post('/', requireRole('admin'), async (req, res, next) => {
  try {
    const data = createSiteSchema.parse(req.body);
    const { apiKey, keyHash, keyPrefix } = generateApiKey('pw_live');
    const webhookSecret = generateWebhookSecret();
    const webhookSecretEnc = encryptSecret(webhookSecret, env.ENCRYPTION_KEY);

    const site = await prisma.site.create({
      data: {
        name: data.name,
        domain: data.domain.toLowerCase().trim(),
        integrationMode: data.integrationMode,
        apiKeyHash: keyHash,
        apiKeyPrefix: keyPrefix,
        webhookSecretEnc,
        abandonmentMinutes: data.abandonmentMinutes,
        allowedStartHour: data.allowedStartHour,
        allowedEndHour: data.allowedEndHour,
        timezone: data.timezone,
        defaultCountryCode: data.defaultCountryCode,
        maxDiscountPercent: data.maxDiscountPercent,
        allowFreeDelivery: data.allowFreeDelivery,
        sandboxMode: data.sandboxMode,
        sandboxTestPhone: data.sandboxTestPhone || null,
        pullApiUrl: data.pullApiUrl || null,
        pullAuthHeaderEnc: data.pullAuthHeader
          ? encryptSecret(data.pullAuthHeader, env.ENCRYPTION_KEY)
          : null,
        pullIntervalMinutes: data.pullIntervalMinutes,
        pullFieldMapping: (data.pullFieldMapping || DEFAULT_PULL_FIELD_MAPPING) as any,
        knowledgeBase: data.knowledgeBase || '',
        brandVoice: data.brandVoice,
        productSummary: data.productSummary,
        deliveryPolicy: data.deliveryPolicy,
        returnPolicy: data.returnPolicy,
        paymentPolicy: data.paymentPolicy,
        faqContent: data.faqContent,
        ...(data.whatsappAccountId
          ? { accountMapping: { create: { whatsappAccountId: data.whatsappAccountId } } }
          : {}),
      },
      include: { accountMapping: { include: { whatsappAccount: true } } },
    });

    // Provision default 3-step recovery sequence
    const seq = await prisma.sequence.create({
      data: { siteId: site.id, name: 'Default Cart Recovery', isActive: true },
    });
    for (const s of DEFAULT_SEQUENCE_STEPS) {
      await prisma.sequenceStep.create({
        data: {
          siteId: site.id,
          sequenceId: seq.id,
          stepOrder: s.stepOrder,
          name: s.name,
          delayMinutes: s.delayMinutes,
          variants: s.variants,
          discountCode: s.discountCode || null,
          discountPercent: s.discountPercent || null,
          freeDelivery: s.freeDelivery,
          templateName: s.templateName,
          templateLanguage: s.templateLanguage,
          templateParams: ['customer_name', 'product_name', 'recovery_url'],
          isActive: true,
        },
      });
    }

    res.status(201).json({
      site: formatSite(site),
      credentials: {
        apiKey,
        webhookSecret,
        note: 'Save these credentials now. The full API key is not stored in plaintext and cannot be viewed again.',
      },
    });
  } catch (err) {
    next(err);
  }
});

sitesRouter.patch('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const data = updateSiteSchema.parse(req.body);
    const { whatsappAccountId, pullAuthHeader, ...rest } = data;

    const updateData: any = { ...rest };
    if (pullAuthHeader !== undefined) {
      updateData.pullAuthHeaderEnc = pullAuthHeader
        ? encryptSecret(pullAuthHeader, env.ENCRYPTION_KEY)
        : null;
    }

    const site = await prisma.site.update({
      where: { id: String(req.params.id) },
      data: updateData,
    });

    if (whatsappAccountId !== undefined) {
      if (whatsappAccountId === null) {
        await prisma.siteAccountMapping.deleteMany({ where: { siteId: site.id } });
      } else {
        await prisma.siteAccountMapping.upsert({
          where: { siteId: site.id },
          create: { siteId: site.id, whatsappAccountId },
          update: { whatsappAccountId },
        });
      }
    }

    const fresh = await prisma.site.findUnique({
      where: { id: site.id },
      include: { accountMapping: { include: { whatsappAccount: true } } },
    });
    res.json({ site: formatSite(fresh) });
  } catch (err) {
    next(err);
  }
});

sitesRouter.post('/:id/rotate-keys', requireRole('admin'), async (req, res, next) => {
  try {
    const { apiKey, keyHash, keyPrefix } = generateApiKey('pw_live');
    const webhookSecret = generateWebhookSecret();
    const webhookSecretEnc = encryptSecret(webhookSecret, env.ENCRYPTION_KEY);

    const site = await prisma.site.update({
      where: { id: String(req.params.id) },
      data: { apiKeyHash: keyHash, apiKeyPrefix: keyPrefix, webhookSecretEnc },
      include: { accountMapping: { include: { whatsappAccount: true } } },
    });

    res.json({
      site: formatSite(site),
      credentials: { apiKey, webhookSecret },
    });
  } catch (err) {
    next(err);
  }
});

sitesRouter.delete('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    await prisma.site.delete({ where: { id: String(req.params.id) } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

sitesRouter.post('/:id/test-message', async (req, res, next) => {
  try {
    const parsed = testMessageSchema.parse(req.body);
    const site = await prisma.site.findUnique({
      where: { id: req.params.id },
      include: { accountMapping: { include: { whatsappAccount: true } } },
    });
    if (!site) {
      res.status(404).json({ error: 'Site not found' });
      return;
    }

    const phoneCheck = normalizePhone(parsed.phone, site.defaultCountryCode || '91');
    if (!phoneCheck.valid || !phoneCheck.e164) {
      res.status(400).json({ error: phoneCheck.error || 'Invalid phone number' });
      return;
    }

    const account = site.accountMapping?.whatsappAccount;
    if (!account) {
      res.status(400).json({ error: 'No WhatsApp account linked to this site' });
      return;
    }

    const text =
      parsed.message ||
      `Hello! This is a test message from Pulse WhatsApp for *${site.name}*. Your connection is working!`;

    const provider = getProviderForAccount(account);
    const result = await provider.sendText({ to: phoneCheck.e164, body: text });

    await prisma.eventLog.create({
      data: {
        siteId: site.id,
        eventType: 'test_message_sent',
        source: 'admin',
        phone: phoneCheck.e164,
        status: result.success ? 'ok' : 'error',
        errorMessage: result.error || null,
      },
    });

    res.status(result.success ? 200 : 502).json({
      success: result.success,
      to: phoneCheck.e164,
      provider: account.provider,
      providerMessageId: result.providerMessageId,
      error: result.error,
    });
  } catch (err) {
    next(err);
  }
});

sitesRouter.post('/:id/analyze-knowledge', requireRole('admin'), async (req, res, next) => {
  try {
    const site = await prisma.site.findUnique({ where: { id: String(req.params.id) } });
    if (!site) {
      res.status(404).json({ error: 'Site not found' });
      return;
    }

    const rawDoc = String(req.body?.knowledgeBase ?? site.knowledgeBase ?? '').trim();
    if (rawDoc.length < 20) {
      res.status(400).json({ error: 'Please paste your Knowledge Base document (at least 20 characters) first.' });
      return;
    }

    const settings = await getResolvedSettings();
    const apiKey =
      settings.aiProvider === 'openai'
        ? settings.openaiApiKey
        : settings.aiProvider === 'gemini'
          ? settings.geminiApiKey
          : settings.anthropicApiKey;

    const extracted = await analyzeKnowledgeBaseWithAI(rawDoc, {
      provider: settings.aiProvider,
      model: settings.aiModel,
      apiKey,
    });

    const updated = await prisma.site.update({
      where: { id: site.id },
      data: {
        knowledgeBase: rawDoc,
        ...extracted,
      },
      include: { accountMapping: { include: { whatsappAccount: true } } },
    });

    res.json({
      site: formatSite(updated),
      extracted,
      provider: settings.aiProvider,
      model: settings.aiModel,
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'AI knowledge analysis failed' });
  }
});

sitesRouter.post('/:id/pull-now', requireRole('admin'), async (req, res, next) => {
  try {
    const summary = await pullSiteCarts(String(req.params.id));
    res.json({ summary });
  } catch (err) {
    next(err);
  }
});

// Privacy / compliance: delete all customer data for a phone number on a specific site
sitesRouter.delete('/:id/customers/:phone', requireRole('admin'), async (req, res, next) => {
  try {
    const site = await prisma.site.findUnique({ where: { id: String(req.params.id) } });
    if (!site) {
      res.status(404).json({ error: 'Site not found' });
      return;
    }
    const phoneCheck = normalizePhone(String(req.params.phone), site.defaultCountryCode || '91');
    if (!phoneCheck.valid || !phoneCheck.e164) {
      res.status(400).json({ error: phoneCheck.error || 'Invalid phone number' });
      return;
    }
    const phone = phoneCheck.e164;

    const [carts, convs, optOuts, handoffs, events] = await prisma.$transaction([
      prisma.cart.deleteMany({ where: { siteId: site.id, phone } }),
      prisma.conversation.deleteMany({ where: { siteId: site.id, phone } }),
      prisma.optOut.deleteMany({ where: { siteId: site.id, phone } }),
      prisma.handoff.deleteMany({ where: { siteId: site.id, phone } }),
      prisma.eventLog.deleteMany({ where: { siteId: site.id, phone } }),
    ]);

    res.json({
      deleted: true,
      phone,
      removed: {
        carts: carts.count,
        conversations: convs.count,
        optOuts: optOuts.count,
        handoffs: handoffs.count,
        events: events.count,
      },
    });
  } catch (err) {
    next(err);
  }
});
