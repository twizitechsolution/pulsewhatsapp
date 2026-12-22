import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { prisma } from '@pulse/db';
import { createLogger } from '@pulse/shared';
import { dispatchScheduledMessage } from '@pulse/api/dist/services/dispatch-service';
import { processCartAbandonment } from '@pulse/api/dist/services/sequence-service';
import { pullSiteCarts } from '@pulse/api/dist/services/pull-sync-service';

const logger = createLogger('pulse-worker');
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

const QUEUE_NAMES = {
  ABANDONMENT: 'cart-abandonment',
  MESSAGE_SEND: 'message-send',
  CART_PULL: 'cart-pull',
} as const;

const connection = new IORedis(REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
});

connection.on('error', (err) => {
  logger.error({ err: err.message }, 'Worker Redis error');
});

const abandonmentWorker = new Worker(
  QUEUE_NAMES.ABANDONMENT,
  async (job) => {
    const { siteId, cartId, recoveryVersion } = job.data;
    logger.info({ jobId: job.id, siteId, cartId }, 'Processing cart abandonment check');
    const result = await processCartAbandonment(siteId, cartId, recoveryVersion);
    logger.info({ jobId: job.id, result }, 'Abandonment check complete');
    return result;
  },
  { connection, concurrency: 5 }
);

const messageSendWorker = new Worker(
  QUEUE_NAMES.MESSAGE_SEND,
  async (job) => {
    const { scheduledMessageId } = job.data;
    logger.info({ jobId: job.id, scheduledMessageId }, 'Dispatching scheduled message');
    const result = await dispatchScheduledMessage(scheduledMessageId);
    logger.info({ jobId: job.id, scheduledMessageId, result }, 'Dispatch outcome');
    if (result.outcome === 'failed') {
      throw new Error(result.reason || 'Dispatch failed');
    }
    return result;
  },
  { connection, concurrency: 2 }
);

const cartPullWorker = new Worker(
  QUEUE_NAMES.CART_PULL,
  async (job) => {
    const { siteId } = job.data;
    logger.info({ jobId: job.id, siteId }, 'Running pull sync for site');
    return pullSiteCarts(siteId);
  },
  { connection, concurrency: 2 }
);

// Periodic recovery sweeper:
// 1. Detects any overdue 'active' carts (safety net if a delayed BullMQ job was missed/dropped)
// 2. Dispatches any due pending or held_disconnected scheduled messages
// 3. Polls active pull-mode sites that are due
async function runRecoverySweep() {
  try {
    const now = new Date();

    // 1. Sweep overdue active carts for every active site
    const activeSites = await prisma.site.findMany({
      where: { status: 'active' },
      select: { id: true, abandonmentMinutes: true },
    });

    for (const site of activeSites) {
      const cutoff = new Date(now.getTime() - Math.max(1, site.abandonmentMinutes) * 60 * 1000);
      const overdueCarts = await prisma.cart.findMany({
        where: {
          siteId: site.id,
          status: 'active',
          whatsappConsent: true,
          lastActivityAt: { lte: cutoff },
        },
        select: { id: true, recoveryVersion: true },
        take: 25,
        orderBy: { lastActivityAt: 'asc' },
      });

      for (const c of overdueCarts) {
        await processCartAbandonment(site.id, c.id, c.recoveryVersion).catch((err) => {
          logger.warn({ err: err?.message, cartId: c.id }, 'Sweep abandonment error');
        });
      }
    }

    // 2. Dispatch any due pending or held_disconnected messages
    const dueMessages = await prisma.scheduledMessage.findMany({
      where: {
        status: { in: ['pending', 'held_disconnected'] },
        scheduledFor: { lte: now },
      },
      take: 25,
      orderBy: { scheduledFor: 'asc' },
    });

    for (const msg of dueMessages) {
      await dispatchScheduledMessage(msg.id).catch((err) => {
        logger.warn({ err: err?.message, id: msg.id }, 'Sweep dispatch error');
      });
    }

    // 3. Poll active pull-mode sites that are due
    const pullSites = await prisma.site.findMany({
      where: { status: 'active', integrationMode: 'pull', pullApiUrl: { not: null } },
    });
    for (const site of pullSites) {
      const intervalMs = Math.max(1, site.pullIntervalMinutes) * 60 * 1000;
      const lastPulled = site.lastPulledAt?.getTime() || 0;
      if (now.getTime() - lastPulled >= intervalMs) {
        await pullSiteCarts(site.id).catch((err) => {
          logger.warn({ err: err?.message, siteId: site.id }, 'Pull sync sweep error');
        });
      }
    }
  } catch (err: any) {
    logger.error({ err: err?.message }, 'Recovery sweep failed');
  }
}

const sweepTimer = setInterval(runRecoverySweep, 30_000);
runRecoverySweep();

for (const w of [abandonmentWorker, messageSendWorker, cartPullWorker]) {
  w.on('failed', (job, err) => {
    logger.error({ queue: w.name, jobId: job?.id, err: err.message }, 'Job failed');
  });
}

logger.info('Pulse WhatsApp Worker started (queues: abandonment, message-send, cart-pull)');

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down worker gracefully...');
  clearInterval(sweepTimer);
  await Promise.allSettled([
    abandonmentWorker.close(),
    messageSendWorker.close(),
    cartPullWorker.close(),
    connection.quit(),
    prisma.$disconnect(),
  ]);
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
