import { Router } from 'express';
import { prisma } from '@pulse/db';
import { requireAuth } from '../middleware/auth';

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth);

analyticsRouter.get('/', async (req, res, next) => {
  try {
    const { siteId, from, to } = req.query as Record<string, string>;
    const toDate = to ? new Date(to) : new Date();
    const fromDate = from ? new Date(from) : new Date(toDate.getTime() - 30 * 24 * 60 * 60 * 1000);

    const cartWhere: any = {
      createdAt: { gte: fromDate, lte: toDate },
      ...(siteId ? { siteId } : {}),
    };

    const msgWhere: any = {
      createdAt: { gte: fromDate, lte: toDate },
      ...(siteId ? { siteId } : {}),
    };

    const [carts, messages, sites, openHandoffs, unreadAlerts] = await Promise.all([
      prisma.cart.findMany({
        where: cartWhere,
        select: {
          siteId: true,
          status: true,
          cartTotal: true,
          recoveredRevenue: true,
          createdAt: true,
        },
      }),
      prisma.message.findMany({
        where: msgWhere,
        select: {
          siteId: true,
          direction: true,
          status: true,
          estimatedCost: true,
          createdAt: true,
        },
      }),
      prisma.site.findMany({
        where: siteId ? { id: siteId } : undefined,
        select: { id: true, name: true, domain: true, status: true },
      }),
      prisma.handoff.count({ where: { status: 'open', ...(siteId ? { siteId } : {}) } }),
      prisma.alert.count({ where: { isRead: false, ...(siteId ? { siteId } : {}) } }),
    ]);

    const abandonedStatuses = new Set(['abandoned', 'recovering', 'recovered', 'lost']);
    const cartsAbandoned = carts.filter((c) => abandonedStatuses.has(c.status)).length;
    const cartsRecovered = carts.filter((c) => c.status === 'recovered').length;
    const recoveredRevenue = carts
      .filter((c) => c.status === 'recovered')
      .reduce((sum, c) => sum + (c.recoveredRevenue ?? c.cartTotal ?? 0), 0);
    const messagesSent = messages.filter((m) => m.direction === 'outbound').length;
    const repliesReceived = messages.filter((m) => m.direction === 'inbound').length;
    const messageCost = messages.reduce((sum, m) => sum + (m.estimatedCost || 0), 0);
    const recoveryRate = cartsAbandoned > 0 ? Number(((cartsRecovered / cartsAbandoned) * 100).toFixed(1)) : 0;

    // Daily timeseries for charts
    const dayMap = new Map<
      string,
      { date: string; abandoned: number; recovered: number; revenue: number; sent: number; replies: number }
    >();

    const ensureDay = (d: Date) => {
      const key = d.toISOString().slice(0, 10);
      if (!dayMap.has(key)) {
        dayMap.set(key, { date: key, abandoned: 0, recovered: 0, revenue: 0, sent: 0, replies: 0 });
      }
      return dayMap.get(key)!;
    };

    for (const c of carts) {
      const entry = ensureDay(c.createdAt);
      if (abandonedStatuses.has(c.status)) entry.abandoned++;
      if (c.status === 'recovered') {
        entry.recovered++;
        entry.revenue += c.recoveredRevenue ?? c.cartTotal ?? 0;
      }
    }
    for (const m of messages) {
      const entry = ensureDay(m.createdAt);
      if (m.direction === 'outbound') entry.sent++;
      else entry.replies++;
    }

    const timeseries = [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date));

    // Per-site breakdown table
    const bySite = sites.map((s) => {
      const sc = carts.filter((c) => c.siteId === s.id);
      const sm = messages.filter((m) => m.siteId === s.id);
      const sAbandoned = sc.filter((c) => abandonedStatuses.has(c.status)).length;
      const sRecovered = sc.filter((c) => c.status === 'recovered').length;
      const sRevenue = sc
        .filter((c) => c.status === 'recovered')
        .reduce((sum, c) => sum + (c.recoveredRevenue ?? c.cartTotal ?? 0), 0);
      return {
        siteId: s.id,
        siteName: s.name,
        domain: s.domain,
        status: s.status,
        cartsAbandoned: sAbandoned,
        cartsRecovered: sRecovered,
        recoveryRate: sAbandoned > 0 ? Number(((sRecovered / sAbandoned) * 100).toFixed(1)) : 0,
        recoveredRevenue: Number(sRevenue.toFixed(2)),
        messagesSent: sm.filter((m) => m.direction === 'outbound').length,
        repliesReceived: sm.filter((m) => m.direction === 'inbound').length,
        messageCost: Number(sm.reduce((sum, m) => sum + (m.estimatedCost || 0), 0).toFixed(2)),
      };
    });

    res.json({
      range: { from: fromDate.toISOString(), to: toDate.toISOString() },
      summary: {
        cartsTotal: carts.length,
        cartsAbandoned,
        messagesSent,
        repliesReceived,
        cartsRecovered,
        recoveredRevenue: Number(recoveredRevenue.toFixed(2)),
        recoveryRate,
        messageCost: Number(messageCost.toFixed(2)),
        openHandoffs,
        unreadAlerts,
      },
      timeseries,
      bySite,
    });
  } catch (err) {
    next(err);
  }
});
