import { Router } from 'express';
import { prisma } from '@pulse/db';
import { createAccountSchema, encryptSecret, testMessageSchema, updateAccountSchema, normalizePhone } from '@pulse/shared';
import { env } from '../config/env';
import { requireAuth, requireRole } from '../middleware/auth';
import { getProviderForAccount, sanitizeAccountForApi } from '../services/account-service';

export const accountsRouter = Router();
accountsRouter.use(requireAuth);

accountsRouter.get('/', async (_req, res, next) => {
  try {
    const accounts = await prisma.whatsAppAccount.findMany({
      include: {
        siteMappings: {
          include: { site: { select: { id: true, name: true, domain: true, status: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      accounts: accounts.map((a) => ({
        ...sanitizeAccountForApi(a),
        sites: a.siteMappings.map((m) => m.site),
      })),
    });
  } catch (err) {
    next(err);
  }
});

accountsRouter.post('/', requireRole('admin'), async (req, res, next) => {
  try {
    const data = createAccountSchema.parse(req.body);
    const instanceName =
      data.provider === 'evolution'
        ? (data.evolutionInstanceName || data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'))
        : null;

    const account = await prisma.whatsAppAccount.create({
      data: {
        name: data.name,
        provider: data.provider,
        phoneNumber: data.phoneNumber || null,
        status: 'disconnected',
        evolutionInstanceName: instanceName,
        evolutionApiUrl: data.evolutionApiUrl || (data.provider === 'evolution' ? env.EVOLUTION_API_URL : null),
        evolutionApiKeyEnc: data.evolutionApiKey
          ? encryptSecret(data.evolutionApiKey, env.ENCRYPTION_KEY)
          : null,
        metaPhoneNumberId: data.metaPhoneNumberId || null,
        metaWabaId: data.metaWabaId || null,
        metaAccessTokenEnc: data.metaAccessToken
          ? encryptSecret(data.metaAccessToken, env.ENCRYPTION_KEY)
          : null,
        metaWebhookVerifyToken: data.metaWebhookVerifyToken || null,
        dailyCap: data.dailyCap,
        minDelaySeconds: data.minDelaySeconds,
        maxDelaySeconds: data.maxDelaySeconds,
        errorPauseThreshold: data.errorPauseThreshold,
      },
    });

    res.status(201).json({ account: sanitizeAccountForApi(account) });
  } catch (err) {
    next(err);
  }
});

accountsRouter.patch('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    const data = updateAccountSchema.parse(req.body);
    const updateData: any = {
      name: data.name,
      provider: data.provider,
      phoneNumber: data.phoneNumber,
      status: data.status,
      evolutionInstanceName: data.evolutionInstanceName,
      evolutionApiUrl: data.evolutionApiUrl,
      metaPhoneNumberId: data.metaPhoneNumberId,
      metaWabaId: data.metaWabaId,
      metaWebhookVerifyToken: data.metaWebhookVerifyToken,
      dailyCap: data.dailyCap,
      minDelaySeconds: data.minDelaySeconds,
      maxDelaySeconds: data.maxDelaySeconds,
      errorPauseThreshold: data.errorPauseThreshold,
    };

    if (data.evolutionApiKey) {
      updateData.evolutionApiKeyEnc = encryptSecret(data.evolutionApiKey, env.ENCRYPTION_KEY);
    }
    if (data.metaAccessToken) {
      updateData.metaAccessTokenEnc = encryptSecret(data.metaAccessToken, env.ENCRYPTION_KEY);
    }
    if (data.status === 'active') {
      updateData.consecutiveErrors = 0;
    }

    // Strip undefined keys
    Object.keys(updateData).forEach((k) => updateData[k] === undefined && delete updateData[k]);

    const account = await prisma.whatsAppAccount.update({
      where: { id: String(req.params.id) },
      data: updateData,
    });
    res.json({ account: sanitizeAccountForApi(account) });
  } catch (err) {
    next(err);
  }
});

accountsRouter.delete('/:id', requireRole('admin'), async (req, res, next) => {
  try {
    await prisma.siteAccountMapping.deleteMany({ where: { whatsappAccountId: String(req.params.id) } });
    await prisma.whatsAppAccount.delete({ where: { id: String(req.params.id) } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

// Create Evolution instance & configure webhook URL
accountsRouter.post('/:id/evolution/init', requireRole('admin'), async (req, res, next) => {
  try {
    const account = await prisma.whatsAppAccount.findUnique({ where: { id: String(req.params.id) } });
    if (!account || account.provider !== 'evolution') {
      res.status(404).json({ error: 'Evolution WhatsApp account not found' });
      return;
    }
    const provider = getProviderForAccount(account);
    const webhookUrl = `${env.APP_BASE_URL.replace(/\/+$/, '')}/api/v1/webhooks/evolution`;
    const result = await provider.createInstance!(webhookUrl);
    res.json({ ...result, webhookUrl });
  } catch (err) {
    next(err);
  }
});

// Fetch QR code for Evolution account
accountsRouter.get('/:id/qr', requireRole('admin'), async (req, res, next) => {
  try {
    const account = await prisma.whatsAppAccount.findUnique({ where: { id: String(req.params.id) } });
    if (!account || account.provider !== 'evolution') {
      res.status(404).json({ error: 'Evolution WhatsApp account not found' });
      return;
    }
    const provider = getProviderForAccount(account);
    const qr = await provider.getQrCode!();
    if (qr.connected) {
      await prisma.whatsAppAccount.update({
        where: { id: account.id },
        data: { status: 'active', lastConnectedAt: new Date(), consecutiveErrors: 0 },
      });
    }
    res.json(qr);
  } catch (err) {
    next(err);
  }
});

// Live connection status check
accountsRouter.get('/:id/status', async (req, res, next) => {
  try {
    const account = await prisma.whatsAppAccount.findUnique({ where: { id: req.params.id } });
    if (!account) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const provider = getProviderForAccount(account);
    const status = await provider.getConnectionStatus();

    const nextDbStatus =
      account.status === 'paused' ? 'paused' : status.connected ? 'active' : 'disconnected';

    const rawErr = (status.raw as any)?.error;
    const errorMessage = status.connected
      ? null
      : typeof rawErr === 'string'
        ? rawErr
        : rawErr?.message || null;

    await prisma.whatsAppAccount.update({
      where: { id: account.id },
      data: {
        status: nextDbStatus,
        phoneNumber: status.phoneNumber || account.phoneNumber,
        lastError: errorMessage,
        ...(status.connected ? { lastConnectedAt: new Date(), consecutiveErrors: 0 } : {}),
      },
    });

    res.json({ ...status, dbStatus: nextDbStatus, error: errorMessage });
  } catch (err) {
    next(err);
  }
});

accountsRouter.post('/:id/disconnect', requireRole('admin'), async (req, res, next) => {
  try {
    const account = await prisma.whatsAppAccount.findUnique({ where: { id: String(req.params.id) } });
    if (!account) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const provider = getProviderForAccount(account);
    const ok = provider.disconnect ? await provider.disconnect() : true;
    await prisma.whatsAppAccount.update({
      where: { id: account.id },
      data: { status: 'disconnected', lastDisconnectedAt: new Date() },
    });
    res.json({ disconnected: ok });
  } catch (err) {
    next(err);
  }
});

accountsRouter.post('/:id/check-numbers', async (req, res, next) => {
  try {
    const rawPhones = Array.isArray(req.body?.phones) ? req.body.phones : [];
    const phones = [...new Set(rawPhones.map((p: any) => String(p || '').trim()).filter(Boolean))].slice(0, 100);
    if (phones.length === 0) {
      res.status(400).json({ error: 'Provide at least one phone number in "phones" array (max 100).' });
      return;
    }

    const account = await prisma.whatsAppAccount.findUnique({ where: { id: String(req.params.id) } });
    if (!account) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }

    const provider = getProviderForAccount(account);
    if (!provider.checkNumberExists) {
      res.status(400).json({ error: `Number filtering is supported for Evolution API accounts (not "${account.provider}").` });
      return;
    }

    const results = [];
    for (const raw of phones as string[]) {
      const norm = normalizePhone(raw, '91');
      if (!norm.valid || !norm.e164) {
        results.push({ input: raw, validFormat: false, exists: false, error: norm.error || 'Invalid format' });
        continue;
      }
      const check = await provider.checkNumberExists(norm.e164);
      results.push({
        input: raw,
        phone: norm.e164,
        validFormat: true,
        checked: check.checked,
        exists: check.exists,
        jid: check.jid || null,
        error: check.error || null,
      });
    }

    const activeCount = results.filter((r) => r.exists && r.validFormat).length;
    res.json({
      total: results.length,
      onWhatsApp: activeCount,
      notOnWhatsApp: results.length - activeCount,
      results,
    });
  } catch (err) {
    next(err);
  }
});

accountsRouter.post('/:id/test-message', async (req, res, next) => {
  try {
    const parsed = testMessageSchema.parse(req.body);
    const account = await prisma.whatsAppAccount.findUnique({ where: { id: req.params.id } });
    if (!account) {
      res.status(404).json({ error: 'Account not found' });
      return;
    }
    const phoneCheck = normalizePhone(parsed.phone, '91');
    if (!phoneCheck.valid || !phoneCheck.e164) {
      res.status(400).json({ error: phoneCheck.error || 'Invalid phone number' });
      return;
    }
    const provider = getProviderForAccount(account);
    const result = await provider.sendText({
      to: phoneCheck.e164,
      body: parsed.message || `Pulse WhatsApp test message from account "${account.name}".`,
    });
    res.status(result.success ? 200 : 502).json(result);
  } catch (err) {
    next(err);
  }
});
