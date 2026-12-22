import { Router } from 'express';
import { prisma } from '@pulse/db';
import { requireAuth } from '../middleware/auth';
import { cancelPendingMessagesForCart, markOrderCompleted } from '../services/cart-service';

export const cartsRouter = Router();
cartsRouter.use(requireAuth);

cartsRouter.get('/', async (req, res, next) => {
  try {
    const { siteId, status, from, to, search, limit = '50', offset = '0' } = req.query as Record<string, string>;

    const where: any = {};
    if (siteId) where.siteId = siteId;
    if (status === 'abandoned') {
      // Include both 'abandoned' and 'recovering' so users see all unpaid dropped carts
      where.status = { in: ['abandoned', 'recovering'] };
    } else if (status) {
      where.status = status;
    }
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to) where.createdAt.lte = new Date(to);
    }
    if (search) {
      where.OR = [
        { customerName: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search } },
        { externalCartId: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [carts, total] = await Promise.all([
      prisma.cart.findMany({
        where,
        include: {
          site: { select: { id: true, name: true, domain: true, sandboxMode: true } },
          items: true,
          _count: { select: { scheduledMessages: true } },
        },
        orderBy: { lastActivityAt: 'desc' },
        take: Math.min(Number(limit) || 50, 200),
        skip: Math.max(Number(offset) || 0, 0),
      }),
      prisma.cart.count({ where }),
    ]);

    res.json({ carts, total });
  } catch (err) {
    next(err);
  }
});

cartsRouter.get('/:id', async (req, res, next) => {
  try {
    const cart = await prisma.cart.findUnique({
      where: { id: req.params.id },
      include: {
        site: { select: { id: true, name: true, domain: true, currency: true, sandboxMode: true } as any },
        items: true,
        scheduledMessages: {
          include: { step: { select: { stepOrder: true, name: true, delayMinutes: true } } },
          orderBy: { scheduledFor: 'asc' },
        },
        conversations: {
          include: {
            messages: { orderBy: { createdAt: 'asc' } },
          },
        },
        aiLogs: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!cart) {
      res.status(404).json({ error: 'Cart not found' });
      return;
    }
    res.json({ cart });
  } catch (err) {
    next(err);
  }
});

cartsRouter.post('/:id/mark-recovered', async (req, res, next) => {
  try {
    const cart = await prisma.cart.findUnique({ where: { id: req.params.id } });
    if (!cart) {
      res.status(404).json({ error: 'Cart not found' });
      return;
    }
    const result = await markOrderCompleted(
      cart.siteId,
      { externalCartId: cart.externalCartId, orderTotal: cart.cartTotal },
      'admin'
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

cartsRouter.post('/:id/cancel', async (req, res, next) => {
  try {
    const cancelled = await cancelPendingMessagesForCart(req.params.id, 'Cancelled manually by admin');
    await prisma.cart.update({ where: { id: req.params.id }, data: { status: 'lost' } });
    res.json({ cancelled });
  } catch (err) {
    next(err);
  }
});
