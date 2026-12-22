import { prisma } from '@pulse/db';
import { normalizePhone, type upsertCartSchema } from '@pulse/shared';
import type { z } from 'zod';
import { logger } from '../config/env';
import { getQueues } from '../queues/client';

export type UpsertCartInput = z.infer<typeof upsertCartSchema>;

/**
 * Cancels all pending / held scheduled messages for a cart immediately.
 */
export async function cancelPendingMessagesForCart(cartId: string, reason: string): Promise<number> {
  const result = await prisma.scheduledMessage.updateMany({
    where: {
      cartId,
      status: { in: ['pending', 'held_disconnected'] },
    },
    data: {
      status: 'cancelled',
      lastError: reason,
    },
  });
  return result.count;
}

/**
 * Cancels all pending / held scheduled messages for a phone within a specific site.
 */
export async function cancelPendingMessagesForPhone(
  siteId: string,
  phone: string,
  reason: string
): Promise<number> {
  const result = await prisma.scheduledMessage.updateMany({
    where: {
      siteId,
      phone,
      status: { in: ['pending', 'held_disconnected'] },
    },
    data: {
      status: 'cancelled',
      lastError: reason,
    },
  });
  return result.count;
}

/**
 * Upserts a cart from Push API or Pull Sync, normalizes the phone number,
 * enforces no duplicate active recoveries per phone, and schedules abandonment check.
 */
export async function upsertCartEvent(
  siteId: string,
  input: UpsertCartInput,
  source: 'push_api' | 'pull_sync' = 'push_api'
) {
  const site = await prisma.site.findUnique({ where: { id: siteId } });
  if (!site) throw new Error('Site not found');

  const phoneCheck = normalizePhone(input.phone, site.defaultCountryCode || '91');
  if (!phoneCheck.valid || !phoneCheck.e164) {
    throw Object.assign(new Error(phoneCheck.error || 'Invalid phone number'), { statusCode: 400 });
  }
  const normalizedPhone = phoneCheck.e164;

  // Check if already opted out for this site
  const optOut = await prisma.optOut.findUnique({
    where: { siteId_phone: { siteId, phone: normalizedPhone } },
  });

  const existing = await prisma.cart.findUnique({
    where: { siteId_externalCartId: { siteId, externalCartId: input.externalCartId } },
  });

  // Never reopen a recovered cart
  if (existing && existing.status === 'recovered') {
    return { cart: existing, ignored: true, reason: 'Cart already recovered' };
  }

  const now = new Date();
  const nextStatus = optOut ? 'opted_out' : 'active';
  const recoveryVersion = (existing?.recoveryVersion ?? 0) + 1;

  const cart = await prisma.$transaction(async (tx) => {
    const upserted = await tx.cart.upsert({
      where: { siteId_externalCartId: { siteId, externalCartId: input.externalCartId } },
      create: {
        siteId,
        externalCartId: input.externalCartId,
        customerName: input.customerName || '',
        phone: normalizedPhone,
        email: input.email || null,
        cartTotal: input.cartTotal,
        currency: input.currency || 'INR',
        recoveryUrl: input.recoveryUrl || null,
        whatsappConsent: Boolean(input.whatsappConsent),
        status: nextStatus,
        lastActivityAt: now,
        recoveryVersion,
        metadata: input.metadata ? (input.metadata as any) : undefined,
      },
      update: {
        customerName: input.customerName || existing?.customerName || '',
        phone: normalizedPhone,
        email: input.email ?? existing?.email ?? null,
        cartTotal: input.cartTotal,
        currency: input.currency || 'INR',
        recoveryUrl: input.recoveryUrl ?? existing?.recoveryUrl ?? null,
        whatsappConsent: Boolean(input.whatsappConsent),
        status: nextStatus,
        lastActivityAt: now,
        recoveryVersion,
        metadata: input.metadata ? (input.metadata as any) : undefined,
      },
    });

    // Replace cart items atomically
    await tx.cartItem.deleteMany({ where: { cartId: upserted.id } });
    await tx.cartItem.createMany({
      data: input.items.map((item) => ({
        siteId,
        cartId: upserted.id,
        externalProductId: item.externalProductId || null,
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        imageUrl: item.imageUrl || null,
        productUrl: item.productUrl || null,
      })),
    });

    // If cart activity resumed, cancel any old pending scheduled messages
    await tx.scheduledMessage.updateMany({
      where: {
        cartId: upserted.id,
        status: { in: ['pending', 'held_disconnected'] },
      },
      data: {
        status: 'cancelled',
        lastError: 'Cart updated with new activity',
      },
    });

    await tx.eventLog.create({
      data: {
        siteId,
        eventType: 'cart_upserted',
        source,
        phone: normalizedPhone,
        payload: {
          externalCartId: input.externalCartId,
          cartTotal: input.cartTotal,
          itemCount: input.items.length,
          whatsappConsent: Boolean(input.whatsappConsent),
          optedOut: Boolean(optOut),
        },
      },
    });

    return upserted;
  });

  // Schedule delayed abandonment check if eligible
  if (!optOut && cart.whatsappConsent && site.status === 'active') {
    try {
      const { abandonmentQueue } = getQueues();
      const delayMs = Math.max(1000, site.abandonmentMinutes * 60 * 1000);
      await abandonmentQueue.add(
        'check-abandonment',
        { siteId, cartId: cart.id, recoveryVersion: cart.recoveryVersion },
        {
          delay: delayMs,
          jobId: `abandon:${cart.id}:v${cart.recoveryVersion}`,
        }
      );
    } catch (err: any) {
      logger.warn({ err: err?.message, cartId: cart.id }, 'Failed to enqueue abandonment job (Redis unavailable?)');
    }
  }

  return { cart, ignored: false };
}

/**
 * Marks an order complete for a cart (by externalCartId or phone) and immediately stops all recovery.
 */
export async function markOrderCompleted(
  siteId: string,
  params: {
    externalCartId?: string;
    externalOrderId?: string;
    phone?: string;
    orderTotal?: number;
  },
  source: 'push_api' | 'pull_sync' | 'admin' = 'push_api'
) {
  const site = await prisma.site.findUnique({ where: { id: siteId } });
  if (!site) throw new Error('Site not found');

  let normalizedPhone: string | undefined;
  if (params.phone) {
    const check = normalizePhone(params.phone, site.defaultCountryCode || '91');
    if (check.valid && check.e164) normalizedPhone = check.e164;
  }

  const whereClause: any = {
    siteId,
    status: { in: ['active', 'abandoned', 'recovering'] },
  };
  if (params.externalCartId) {
    whereClause.externalCartId = params.externalCartId;
  } else if (normalizedPhone) {
    whereClause.phone = normalizedPhone;
  } else {
    throw Object.assign(new Error('Provide externalCartId or valid phone'), { statusCode: 400 });
  }

  const matchingCarts = await prisma.cart.findMany({ where: whereClause });
  const now = new Date();
  let cancelledCount = 0;

  for (const cart of matchingCarts) {
    const count = await cancelPendingMessagesForCart(cart.id, 'Order completed');
    cancelledCount += count;

    await prisma.cart.update({
      where: { id: cart.id },
      data: {
        status: 'recovered',
        recoveredAt: now,
        externalOrderId: params.externalOrderId || cart.externalOrderId || null,
        recoveredRevenue: params.orderTotal ?? cart.cartTotal,
      },
    });
  }

  // Also stop pending reminders & close earlier duplicate unpaid carts for the same phone on this site
  const recoveredPhones = new Set<string>(matchingCarts.map((c) => c.phone));
  if (normalizedPhone) recoveredPhones.add(normalizedPhone);
  const recoveredIds = matchingCarts.map((c) => c.id);

  for (const phone of recoveredPhones) {
    cancelledCount += await cancelPendingMessagesForPhone(
      siteId,
      phone,
      'Customer completed a newer order'
    );
    await prisma.cart.updateMany({
      where: {
        siteId,
        phone,
        id: { notIn: recoveredIds },
        status: { in: ['active', 'abandoned', 'recovering'] },
      },
      data: { status: 'lost' },
    });
  }

  await prisma.eventLog.create({
    data: {
      siteId,
      eventType: 'order_completed',
      source,
      phone: normalizedPhone || matchingCarts[0]?.phone || null,
      payload: {
        externalCartId: params.externalCartId,
        externalOrderId: params.externalOrderId,
        cartsRecovered: matchingCarts.length,
        cancelledMessages: cancelledCount,
      },
    },
  });

  return {
    recoveredCarts: matchingCarts.length,
    cancelledMessages: cancelledCount,
  };
}
