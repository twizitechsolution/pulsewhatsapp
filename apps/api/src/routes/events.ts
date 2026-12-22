import { Router } from 'express';
import { prisma } from '@pulse/db';
import { requireAuth } from '../middleware/auth';

export const eventsRouter = Router();
eventsRouter.use(requireAuth);

eventsRouter.get('/alerts', async (_req, res, next) => {
  try {
    const alerts = await prisma.alert.findMany({
      include: {
        site: { select: { id: true, name: true } },
        whatsappAccount: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ alerts });
  } catch (err) {
    next(err);
  }
});

eventsRouter.post('/alerts/:id/read', async (req, res, next) => {
  try {
    const alert = await prisma.alert.update({
      where: { id: req.params.id },
      data: { isRead: true },
    });
    res.json({ alert });
  } catch (err) {
    next(err);
  }
});

eventsRouter.get('/ai-logs', async (req, res, next) => {
  try {
    const { siteId, limit = '50' } = req.query as Record<string, string>;
    const logs = await prisma.aiLog.findMany({
      where: siteId ? { siteId } : undefined,
      include: {
        site: { select: { id: true, name: true } },
        conversation: { select: { id: true, phone: true, customerName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Number(limit) || 50, 200),
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

eventsRouter.get('/logs', async (req, res, next) => {
  try {
    const { siteId, limit = '100' } = req.query as Record<string, string>;
    const logs = await prisma.eventLog.findMany({
      where: siteId ? { siteId } : undefined,
      orderBy: { createdAt: 'desc' },
      take: Math.min(Number(limit) || 100, 200),
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});
