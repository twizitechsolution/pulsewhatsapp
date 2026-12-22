import { prisma } from '@pulse/db';
import { adjustToAllowedSendingTime } from '@pulse/shared';
import { logger } from '../config/env';
import { getQueues } from '../queues/client';

/**
 * Triggered by the abandonment worker after N minutes of inactivity.
 * Checks all stop conditions, prevents duplicate active recoveries per phone,
 * marks the cart abandoned, and schedules every active sequence step.
 */
export async function processCartAbandonment(
  siteId: string,
  cartId: string,
  expectedRecoveryVersion?: number
) {
  const cart = await prisma.cart.findUnique({
    where: { id: cartId },
    include: {
      site: {
        include: {
          sequences: {
            where: { isActive: true },
            include: {
              steps: {
                where: { isActive: true },
                orderBy: { stepOrder: 'asc' },
              },
            },
          },
        },
      },
    },
  });

  if (!cart || cart.siteId !== siteId) {
    return { skipped: true, reason: 'Cart not found' };
  }

  // Guard against stale delayed jobs after cart was updated
  if (expectedRecoveryVersion !== undefined && cart.recoveryVersion !== expectedRecoveryVersion) {
    return { skipped: true, reason: 'Stale recovery version (cart had newer activity)' };
  }

  if (cart.status !== 'active') {
    return { skipped: true, reason: `Cart status is "${cart.status}"` };
  }

  if (cart.site.status !== 'active') {
    return { skipped: true, reason: 'Site is paused' };
  }

  if (!cart.whatsappConsent) {
    return { skipped: true, reason: 'Customer has not opted in (whatsappConsent=false)' };
  }

  // Check opt-out
  const optOut = await prisma.optOut.findUnique({
    where: { siteId_phone: { siteId, phone: cart.phone } },
  });
  if (optOut) {
    await prisma.cart.update({ where: { id: cart.id }, data: { status: 'opted_out' } });
    return { skipped: true, reason: 'Phone is opted out for this site' };
  }

  // Never create two active recoveries for the same phone on the same site
  // (only skip if another recent recovering cart actually still has pending unsent messages)
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const otherRecovering = await prisma.cart.findFirst({
    where: {
      siteId,
      phone: cart.phone,
      id: { not: cart.id },
      status: 'recovering',
      lastActivityAt: { gte: sevenDaysAgo },
      scheduledMessages: {
        some: { status: { in: ['pending', 'held_disconnected', 'sending'] } },
      },
    },
  });
  if (otherRecovering) {
    return { skipped: true, reason: `Another active recovery (${otherRecovering.externalCartId}) already has pending messages for this phone` };
  }

  const sequence = cart.site.sequences[0];
  if (!sequence || sequence.steps.length === 0) {
    await prisma.cart.update({
      where: { id: cart.id },
      data: { status: 'abandoned', abandonedAt: new Date() },
    });
    return { skipped: true, reason: 'No active sequence steps configured for site' };
  }

  const now = new Date();
  await prisma.cart.update({
    where: { id: cart.id },
    data: { status: 'recovering', abandonedAt: now },
  });

  const { messageSendQueue } = getQueues();
  const scheduledRecords = [];

  for (const step of sequence.steps) {
    const rawTarget = new Date(now.getTime() + step.delayMinutes * 60 * 1000);
    const allowedTarget = adjustToAllowedSendingTime(rawTarget, {
      startHour: cart.site.allowedStartHour,
      endHour: cart.site.allowedEndHour,
      timezone: cart.site.timezone || 'Asia/Kolkata',
    });

    const idempotencyKey = `cart:${cart.id}:v${cart.recoveryVersion}:step:${step.id}`;
    const existingMsg = await prisma.scheduledMessage.findUnique({
      where: { idempotencyKey },
    });
    if (existingMsg) continue;

    const record = await prisma.scheduledMessage.create({
      data: {
        siteId,
        cartId: cart.id,
        stepId: step.id,
        phone: cart.phone,
        idempotencyKey,
        status: 'pending',
        scheduledFor: allowedTarget,
      },
    });

    const delayMs = Math.max(0, allowedTarget.getTime() - Date.now());
    try {
      const job = await messageSendQueue.add(
        'send-scheduled-message',
        { scheduledMessageId: record.id },
        {
          delay: delayMs,
          jobId: `msg-${record.id}`,
        }
      );
      await prisma.scheduledMessage.update({
        where: { id: record.id },
        data: { jobId: job.id || null },
      });
    } catch (err: any) {
      logger.warn({ err: err?.message, scheduledMessageId: record.id }, 'Could not enqueue messageSend job');
    }

    scheduledRecords.push(record);
  }

  await prisma.eventLog.create({
    data: {
      siteId,
      eventType: 'cart_abandoned_sequence_scheduled',
      source: 'worker',
      phone: cart.phone,
      payload: { cartId: cart.id, scheduledCount: scheduledRecords.length },
    },
  });

  return { skipped: false, scheduledCount: scheduledRecords.length };
}
