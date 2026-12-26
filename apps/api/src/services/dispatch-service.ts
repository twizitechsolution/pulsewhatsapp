import { prisma } from '@pulse/db';
import {
  getRandomDelayMs,
  isWithinSendingHours,
  pickVariant,
  renderTemplate,
  adjustToAllowedSendingTime,
} from '@pulse/shared';
import { logger } from '../config/env';
import { getProviderForAccount } from './account-service';
import { getResolvedSettings } from './settings-service';

function todayDateInTz(tz = 'Asia/Kolkata'): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Sends a single scheduled message idempotently with all safety controls:
 * - Atomic status claim (pending -> sending) so workers can NEVER double-send
 * - Re-checks cart status, opt-out, site status, human takeover, consent
 * - Allowed sending hours enforcement
 * - Daily cap & random delay for Evolution safety
 * - Disconnected account hold & alert
 * - Error-spike circuit breaker auto-pause & alert
 * - Sandbox mode interceptor
 */
export async function dispatchScheduledMessage(scheduledMessageId: string): Promise<{
  outcome: 'sent' | 'sandbox' | 'cancelled' | 'rescheduled' | 'held' | 'failed' | 'already_processed';
  reason?: string;
}> {
  // Atomic claim inside DB: prevents duplicate delivery across concurrent workers or retries
  const claim = await prisma.scheduledMessage.updateMany({
    where: {
      id: scheduledMessageId,
      status: { in: ['pending', 'held_disconnected'] },
    },
    data: {
      status: 'sending',
      attempts: { increment: 1 },
    },
  });

  if (claim.count === 0) {
    return { outcome: 'already_processed' };
  }

  const scheduled = await prisma.scheduledMessage.findUnique({
    where: { id: scheduledMessageId },
    include: {
      step: true,
      cart: {
        include: {
          items: true,
          site: {
            include: {
              accountMapping: { include: { whatsappAccount: true } },
            },
          },
        },
      },
    },
  });

  if (!scheduled) return { outcome: 'already_processed' };

  const { cart, step } = scheduled;
  const site = cart.site;

  const cancel = async (reason: string) => {
    await prisma.scheduledMessage.update({
      where: { id: scheduled.id },
      data: { status: 'cancelled', lastError: reason },
    });
    return { outcome: 'cancelled' as const, reason };
  };

  // Re-verify all stop conditions right before sending
  if (site.status !== 'active') return cancel('Site is paused');
  if (!cart.whatsappConsent) return cancel('Customer consent is false');
  if (cart.status === 'recovered' || cart.status === 'lost' || cart.status === 'opted_out') {
    return cancel(`Cart is already "${cart.status}"`);
  }

  const optOut = await prisma.optOut.findUnique({
    where: { siteId_phone: { siteId: site.id, phone: cart.phone } },
  });
  if (optOut) {
    await prisma.cart.update({ where: { id: cart.id }, data: { status: 'opted_out' } });
    return cancel('Customer opted out');
  }

  const conversation = await prisma.conversation.findUnique({
    where: { siteId_phone: { siteId: site.id, phone: cart.phone } },
  });
  if (conversation && conversation.owner === 'human') {
    return cancel('Conversation handed over to human agent');
  }

  // Enforce allowed sending hours
  const now = new Date();
  const sendingWindow = {
    startHour: site.allowedStartHour,
    endHour: site.allowedEndHour,
    timezone: site.timezone || 'Asia/Kolkata',
  };
  if (!isWithinSendingHours(now, sendingWindow)) {
    const nextSlot = adjustToAllowedSendingTime(now, sendingWindow);
    await prisma.scheduledMessage.update({
      where: { id: scheduled.id },
      data: { status: 'pending', scheduledFor: nextSlot, lastError: 'Deferred to allowed sending hours' },
    });
    return { outcome: 'rescheduled', reason: `Outside sending hours; moved to ${nextSlot.toISOString()}` };
  }

  // Render message with variant selection & personalization
  const variantIndex =
    step.variants.length > 1 ? Math.floor(Math.random() * step.variants.length) : 0;
  const rawTemplate = pickVariant(step.variants, variantIndex);
  const firstProduct = cart.items[0]?.name || 'your items';
  const renderedBody = renderTemplate(rawTemplate, {
    customer_name: cart.customerName,
    product_name: firstProduct,
    cart_total: cart.cartTotal,
    currency: cart.currency,
    recovery_url: cart.recoveryUrl || '',
    discount_code: step.discountCode || '',
    site_name: site.name,
    item_count: cart.items.length,
  });

  // Upsert conversation for shared inbox history
  const account = site.accountMapping?.whatsappAccount || null;
  const conv =
    conversation ||
    (await prisma.conversation.create({
      data: {
        siteId: site.id,
        whatsappAccountId: account?.id || null,
        cartId: cart.id,
        phone: cart.phone,
        customerName: cart.customerName,
        owner: 'ai',
      },
    }));

  // Sandbox mode: record in DB without sending to real customer
  if (site.sandboxMode) {
    await prisma.$transaction([
      prisma.scheduledMessage.update({
        where: { id: scheduled.id },
        data: {
          status: 'sandbox',
          sentAt: now,
          renderedBody,
          variantIndex,
        },
      }),
      prisma.message.create({
        data: {
          siteId: site.id,
          conversationId: conv.id,
          whatsappAccountId: account?.id || null,
          direction: 'outbound',
          senderType: 'system',
          provider: account?.provider || null,
          body: renderedBody,
          mediaUrl: step.imageUrl || null,
          templateName: step.templateName || null,
          status: 'sandbox',
          isSandbox: true,
          estimatedCost: 0,
        },
      }),
      prisma.conversation.update({
        where: { id: conv.id },
        data: {
          cartId: cart.id,
          lastMessageAt: now,
          lastMessagePreview: renderedBody.slice(0, 120),
        },
      }),
    ]);

    return { outcome: 'sandbox', reason: 'Recorded in sandbox mode (no real message sent)' };
  }

  // Live sending requires a linked WhatsApp account
  if (!account) {
    await prisma.scheduledMessage.update({
      where: { id: scheduled.id },
      data: { status: 'held_disconnected', lastError: 'No WhatsApp account linked to site' },
    });
    return { outcome: 'held', reason: 'No WhatsApp account linked' };
  }

  if (account.status === 'paused') {
    await prisma.scheduledMessage.update({
      where: { id: scheduled.id },
      data: { status: 'held_disconnected', lastError: 'WhatsApp account is paused' },
    });
    return { outcome: 'held', reason: 'WhatsApp account is paused' };
  }

  // Check daily cap
  const today = todayDateInTz(site.timezone || 'Asia/Kolkata');
  const sentToday = account.sentTodayDate === today ? account.sentToday : 0;
  if (sentToday >= account.dailyCap) {
    const tomorrow = adjustToAllowedSendingTime(
      new Date(now.getTime() + 12 * 60 * 60 * 1000),
      sendingWindow
    );
    await prisma.scheduledMessage.update({
      where: { id: scheduled.id },
      data: { status: 'pending', scheduledFor: tomorrow, lastError: 'Daily sending cap reached' },
    });
    return { outcome: 'rescheduled', reason: 'Daily cap reached' };
  }

  // Verify live connection status before sending
  const provider = getProviderForAccount(account);
  if (account.status === 'disconnected') {
    const status = await provider.getConnectionStatus();
    if (!status.connected) {
      await prisma.scheduledMessage.update({
        where: { id: scheduled.id },
        data: { status: 'held_disconnected', lastError: 'WhatsApp account is disconnected' },
      });
      return { outcome: 'held', reason: 'Account disconnected' };
    }
    await prisma.whatsAppAccount.update({
      where: { id: account.id },
      data: { status: 'active', lastConnectedAt: now, phoneNumber: status.phoneNumber || account.phoneNumber },
    });
  }

  // Automatic WhatsApp Number Validator & Filter (before every live send)
  if (provider.checkNumberExists) {
    if (cart.whatsappVerified === false) {
      return cancel('Number is not registered on WhatsApp (cached check)');
    }

    if (cart.whatsappVerified === null || cart.whatsappVerified === undefined) {
      const check = await provider.checkNumberExists(cart.phone);
      if (check.checked) {
        await prisma.cart.update({
          where: { id: cart.id },
          data: {
            whatsappVerified: check.exists,
            whatsappCheckedAt: new Date(),
          },
        });

        if (!check.exists) {
          // Cancel all remaining pending follow-ups for this cart so we never waste quota or risk bans
          await prisma.scheduledMessage.updateMany({
            where: {
              cartId: cart.id,
              id: { not: scheduled.id },
              status: { in: ['pending', 'held_disconnected'] },
            },
            data: {
              status: 'cancelled',
              lastError: 'Number is not registered on WhatsApp',
            },
          });

          await prisma.eventLog.create({
            data: {
              siteId: site.id,
              eventType: 'number_not_on_whatsapp',
              source: 'worker',
              phone: cart.phone,
              status: 'warning',
              payload: { cartId: cart.id, scheduledMessageId: scheduled.id },
            },
          }).catch(() => {});

          logger.info({ phone: cart.phone, cartId: cart.id }, 'Skipped send: number not registered on WhatsApp');
          return cancel('Number is not registered on WhatsApp');
        }
      } else {
        logger.warn({ phone: cart.phone, err: check.error }, 'WhatsApp number check unavailable, proceeding fail-open');
      }
    }
  }

  // Apply anti-ban random delay for Evolution provider
  if (account.provider === 'evolution' && account.maxDelaySeconds > 0) {
    const waitMs = Math.min(getRandomDelayMs(account.minDelaySeconds, account.maxDelaySeconds), 25000);
    await new Promise((r) => setTimeout(r, waitMs));
  }

  // Route: Meta Cloud API uses template messages outside the 24h customer window
  const within24h =
    conv.lastInboundAt && Date.now() - conv.lastInboundAt.getTime() < 24 * 60 * 60 * 1000;

  let result;
  let loggedBody = renderedBody;
  const usedTemplate = Boolean(account.provider === 'cloud_api' && !within24h && step.templateName && provider.sendTemplate);
  if (usedTemplate && provider.sendTemplate) {
    const paramMap: Record<string, string> = {
      customer_name: cart.customerName || 'there',
      first_name: (cart.customerName || 'there').split(/\s+/)[0],
      site_name: site.name || '',
      company_name: site.name || '',
      product_name: firstProduct,
      cart_total: `${cart.currency} ${cart.cartTotal}`,
      recovery_url: cart.recoveryUrl || '',
      discount_code: step.discountCode || '',
    };
    const bodyParams = (step.templateParams || []).map((k) => paramMap[k] ?? k);
    result = await provider.sendTemplate({
      to: cart.phone,
      templateName: step.templateName!,
      languageCode: step.templateLanguage || 'en',
      bodyParams,
      headerImageUrl: step.imageUrl || null,
    });
    // Log Variant #1 (exact template mirror) instead of a random alternative variant
    const primaryVariant = Array.isArray(step.variants) && step.variants.length > 0 ? String(step.variants[0]) : '';
    if (primaryVariant) {
      loggedBody = primaryVariant
        .replace(/\{\{\s*customer_name\s*\}\}/gi, paramMap.customer_name)
        .replace(/\{\{\s*first_name\s*\}\}/gi, paramMap.first_name)
        .replace(/\{\{\s*site_name\s*\}\}/gi, paramMap.site_name)
        .replace(/\{\{\s*company_name\s*\}\}/gi, paramMap.company_name)
        .replace(/\{\{\s*product_name\s*\}\}/gi, paramMap.product_name)
        .replace(/\{\{\s*cart_total\s*\}\}/gi, paramMap.cart_total)
        .replace(/\{\{\s*recovery_url\s*\}\}/gi, paramMap.recovery_url)
        .replace(/\{\{\s*discount_code\s*\}\}/gi, paramMap.discount_code);
    }
  } else {
    result = await provider.sendText({
      to: cart.phone,
      body: renderedBody,
      mediaUrl: step.imageUrl || null,
    });
  }

  const settings = await getResolvedSettings();
  const cost =
    account.provider === 'cloud_api'
      ? settings.estimatedCostCloudApi
      : settings.estimatedCostEvolution;

  if (result.success) {
    await prisma.$transaction([
      prisma.scheduledMessage.update({
        where: { id: scheduled.id },
        data: { status: 'sent', sentAt: new Date(), renderedBody: loggedBody, variantIndex: usedTemplate ? 0 : variantIndex, lastError: null },
      }),
      prisma.message.create({
        data: {
          siteId: site.id,
          conversationId: conv.id,
          whatsappAccountId: account.id,
          direction: 'outbound',
          senderType: 'system',
          provider: account.provider,
          providerMessageId: result.providerMessageId || null,
          body: loggedBody,
          mediaUrl: step.imageUrl || null,
          templateName: usedTemplate ? step.templateName : null,
          status: 'sent',
          estimatedCost: cost,
        },
      }),
      prisma.conversation.update({
        where: { id: conv.id },
        data: {
          cartId: cart.id,
          lastMessageAt: new Date(),
          lastMessagePreview: loggedBody.slice(0, 120),
        },
      }),
      prisma.whatsAppAccount.update({
        where: { id: account.id },
        data: {
          sentToday: account.sentTodayDate === today ? { increment: 1 } : 1,
          sentTodayDate: today,
          consecutiveErrors: 0,
          lastError: null,
        },
      }),
    ]);

    return { outcome: 'sent' };
  }

  // Handle send failure + error spike circuit breaker
  const nextErrors = account.consecutiveErrors + 1;
  const shouldAutoPause = nextErrors >= account.errorPauseThreshold;

  await prisma.whatsAppAccount.update({
    where: { id: account.id },
    data: {
      consecutiveErrors: nextErrors,
      lastError: result.error || 'Send failed',
      ...(shouldAutoPause ? { status: 'paused' } : {}),
    },
  });

  if (shouldAutoPause) {
    await prisma.alert.create({
      data: {
        siteId: site.id,
        whatsappAccountId: account.id,
        severity: 'critical',
        type: 'error_spike_paused',
        title: `WhatsApp account "${account.name}" auto-paused`,
        message: `Paused after ${nextErrors} consecutive sending errors. Last error: ${result.error}`,
      },
    });
    logger.error({ accountId: account.id, nextErrors }, 'Account auto-paused due to error spike');
  }

  await prisma.scheduledMessage.update({
    where: { id: scheduled.id },
    data: {
      status: result.retryable ? 'pending' : 'failed',
      lastError: result.error || 'Send failed',
    },
  });

  return { outcome: 'failed', reason: result.error };
}
