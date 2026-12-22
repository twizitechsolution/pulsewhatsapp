import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '@pulse/db';
import { createUserSchema, encryptSecret, updateSettingsSchema } from '@pulse/shared';
import { env } from '../config/env';
import { requireAuth, requireRole } from '../middleware/auth';
import { getPublicSettings } from '../services/settings-service';

export const settingsRouter = Router();
settingsRouter.use(requireAuth);

settingsRouter.get('/', async (_req, res, next) => {
  try {
    const settings = await getPublicSettings();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

settingsRouter.put('/', requireRole('admin'), async (req, res, next) => {
  try {
    const data = updateSettingsSchema.parse(req.body);
    const updateData: any = {};

    if (data.aiProvider !== undefined) updateData.aiProvider = data.aiProvider;
    if (data.aiModel !== undefined) updateData.aiModel = data.aiModel;
    if (data.teamAlertPhone !== undefined) updateData.teamAlertPhone = data.teamAlertPhone || null;
    if (data.optOutKeywords !== undefined) updateData.optOutKeywords = data.optOutKeywords;
    if (data.handoffKeywords !== undefined) updateData.handoffKeywords = data.handoffKeywords;
    if (data.estimatedCostEvolution !== undefined) {
      updateData.estimatedCostEvolution = data.estimatedCostEvolution;
    }
    if (data.estimatedCostCloudApi !== undefined) {
      updateData.estimatedCostCloudApi = data.estimatedCostCloudApi;
    }
    if (data.openaiApiKey && data.openaiApiKey.trim()) {
      updateData.openaiApiKeyEnc = encryptSecret(data.openaiApiKey.trim(), env.ENCRYPTION_KEY);
    }
    if (data.anthropicApiKey && data.anthropicApiKey.trim()) {
      updateData.anthropicApiKeyEnc = encryptSecret(data.anthropicApiKey.trim(), env.ENCRYPTION_KEY);
    }
    if (data.geminiApiKey && data.geminiApiKey.trim()) {
      updateData.geminiApiKeyEnc = encryptSecret(data.geminiApiKey.trim(), env.ENCRYPTION_KEY);
    }

    await prisma.appSetting.upsert({
      where: { id: 'default' },
      create: { id: 'default', ...updateData },
      update: updateData,
    });

    const settings = await getPublicSettings();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

// User management (admin only)
settingsRouter.get('/users', requireRole('admin'), async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

settingsRouter.post('/users', requireRole('admin'), async (req, res, next) => {
  try {
    const data = createUserSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(data.password, 12);
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase().trim(),
        passwordHash,
        role: data.role,
      },
      select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
    });
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

settingsRouter.delete('/users/:id', requireRole('admin'), async (req, res, next) => {
  try {
    if (req.params.id === req.user!.id) {
      res.status(400).json({ error: 'Cannot delete your own account' });
      return;
    }
    await prisma.user.delete({ where: { id: String(req.params.id) } });
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});
