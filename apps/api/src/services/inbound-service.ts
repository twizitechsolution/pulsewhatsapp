import { prisma } from '@pulse/db';
import { generateAIConversationReply } from '@pulse/ai';
import { decryptSecret, normalizePhone } from '@pulse/shared';
import { downloadMetaMedia } from '@pulse/whatsapp';
import type { NormalizedConnectionEvent, NormalizedInboundMessage } from '@pulse/whatsapp';
import { env, logger } from '../config/env';
import { saveMediaBuffer } from '../routes/media';
import { getProviderForAccount } from './account-service';
import { cancelPendingMessagesForPhone } from './cart-service';
import { getResolvedSettings } from './settings-service';

/**
 * Handles connection state change events from Evolution API webhooks.
 * Creates an alert if disconnected, and resumes held messages if reconnected.
 */
export async function handleConnectionEvent(event: NormalizedConnectionEvent) {
  const account = await prisma.whatsAppAccount.findFirst({
    where:
      event.provider === 'evolution'
        ? { evolutionInstanceName: event.instanceOrPhoneId }
        : { metaPhoneNumberId: event.instanceOrPhoneId },
  });

  if (!account) return { handled: false, reason: 'Account not found' };

  const now = new Date();
  if (event.state === 'open') {
    await prisma.whatsAppAccount.update({
      where: { id: account.id },
      data: {
        status: 'active',
        phoneNumber: event.phoneNumber || account.phoneNumber,
        lastConnectedAt: now,
        consecutiveErrors: 0,
      },
    });
    return { handled: true, status: 'active' };
  }

  if (event.state === 'close') {
    await prisma.whatsAppAccount.update({
      where: { id: account.id },
      data: {
        status: 'disconnected',
        lastDisconnectedAt: now,
      },
    });

    await prisma.alert.create({
      data: {
        whatsappAccountId: account.id,
        severity: 'warning',
        type: 'account_disconnected',
        title: `WhatsApp account "${account.name}" disconnected`,
        message: 'Outbound messages are held until the account reconnects.',
      },
    });
    return { handled: true, status: 'disconnected' };
  }

  return { handled: true, status: event.state };
}

/**
 * Processes a normalized inbound WhatsApp message for the mapped account & site(s).
 * - Deduplicates by providerMessageId
 * - Records in shared inbox
 * - Checks opt-out keywords (stops all messages immediately & records opt-out)
 * - Respects human takeover (AI stays silent if owner === 'human')
 * - Runs AI Conversation Engine & logs to ai_logs
 * - Creates handoff & team alert when needed
 */
export async function handleInboundMessage(msg: NormalizedInboundMessage) {
  if (msg.fromMe) {
    return { handled: false, reason: 'Ignored outbound echo (fromMe=true)' };
  }

  const account = await prisma.whatsAppAccount.findFirst({
    where:
      msg.provider === 'evolution'
        ? { evolutionInstanceName: msg.instanceOrPhoneId }
        : { metaPhoneNumberId: msg.instanceOrPhoneId },
    include: {
      siteMappings: {
        include: { site: true },
      },
    },
  });

  if (!account || account.siteMappings.length === 0) {
    return { handled: false, reason: 'No site mapped to WhatsApp account' };
  }

  const phoneCheck = normalizePhone(msg.fromPhone, '91');
  if (!phoneCheck.valid || !phoneCheck.e164) {
    return { handled: false, reason: `Invalid sender phone: ${msg.fromPhone}` };
  }
  const phone = phoneCheck.e164;

  // Match the site most recently engaged with this phone number (or fallback to first mapped site)
  let site = account.siteMappings[0].site;
  if (account.siteMappings.length > 1) {
    const mappedSiteIds = account.siteMappings.map((m) => m.siteId);
    const recentConv = await prisma.conversation.findFirst({
      where: { siteId: { in: mappedSiteIds }, phone },
      orderBy: { lastMessageAt: 'desc' },
    });
    if (recentConv) {
      const matched = account.siteMappings.find((m) => m.siteId === recentConv.siteId);
      if (matched) site = matched.site;
    } else {
      const recentCart = await prisma.cart.findFirst({
        where: { siteId: { in: mappedSiteIds }, phone },
        orderBy: { lastActivityAt: 'desc' },
      });
      if (recentCart) {
        const matched = account.siteMappings.find((m) => m.siteId === recentCart.siteId);
        if (matched) site = matched.site;
      }
    }
  }

  // Deduplicate webhook retries safely
  const duplicateMsg = await prisma.message.findUnique({
    where: { siteId_providerMessageId: { siteId: site.id, providerMessageId: msg.providerMessageId } },
  });
  if (duplicateMsg) {
    return { handled: false, duplicate: true, reason: 'Duplicate webhook message ignored' };
  }

  // Find latest active/recovering cart for context
  const latestCart = await prisma.cart.findFirst({
    where: { siteId: site.id, phone },
    include: { items: true },
    orderBy: { lastActivityAt: 'desc' },
  });

  // Upsert conversation
  const now = new Date();
  let conv = await prisma.conversation.findUnique({
    where: { siteId_phone: { siteId: site.id, phone } },
  });

  if (!conv) {
    conv = await prisma.conversation.create({
      data: {
        siteId: site.id,
        whatsappAccountId: account.id,
        cartId: latestCart?.id || null,
        phone,
        customerName: msg.senderName || latestCart?.customerName || '',
        owner: 'ai',
        unreadCount: 1,
        lastMessageAt: now,
        lastInboundAt: now,
        lastMessagePreview: msg.body.slice(0, 120),
      },
    });
  } else {
    conv = await prisma.conversation.update({
      where: { id: conv.id },
      data: {
        cartId: latestCart?.id || conv.cartId,
        customerName: conv.customerName || msg.senderName || latestCart?.customerName || '',
        unreadCount: { increment: 1 },
        lastMessageAt: now,
        lastInboundAt: now,
        lastMessagePreview: msg.body.slice(0, 120),
      },
    });
  }

  // Download incoming Meta Cloud API media (image/video/document/audio/sticker) locally
  let resolvedMediaUrl: string | null = msg.mediaUrl || null;
  if (msg.provider === 'cloud_api' && msg.mediaId && !resolvedMediaUrl && account.metaAccessTokenEnc) {
    try {
      const token = decryptSecret(account.metaAccessTokenEnc, env.ENCRYPTION_KEY);
      const downloaded = await downloadMetaMedia(msg.mediaId, token);
      if (downloaded) {
        const saved = saveMediaBuffer(downloaded.buffer, msg.mimeType || downloaded.mimeType, msg.fileName);
        resolvedMediaUrl = saved.relativeUrl;
      }
    } catch (err: any) {
      logger.warn({ err: err?.message, mediaId: msg.mediaId }, 'Failed to download Meta inbound media');
    }
  }

  // Persist inbound message in shared inbox DB
  await prisma.message.create({
    data: {
      siteId: site.id,
      conversationId: conv.id,
      whatsappAccountId: account.id,
      direction: 'inbound',
      senderType: 'customer',
      provider: msg.provider,
      providerMessageId: msg.providerMessageId,
      body: msg.body,
      mediaUrl: resolvedMediaUrl,
      status: 'delivered',
      isSandbox: site.sandboxMode,
    },
  });

  const settings = await getResolvedSettings();

  // If a human already took over, AI stays completely silent — still check opt-out!
  const recentMessages = await prisma.message.findMany({
    where: { conversationId: conv.id },
    orderBy: { createdAt: 'desc' },
    take: 12,
  });

  const history = recentMessages
    .slice(1) // exclude current message just inserted
    .reverse()
    .map((m) => ({
      role: (m.direction === 'inbound' ? 'customer' : 'assistant') as 'customer' | 'assistant',
      body: m.body,
      timestamp: m.createdAt.toISOString(),
    }));

  // If owned by human, only run opt-out check silently (no AI reply)
  const apiKey =
    settings.aiProvider === 'openai'
      ? settings.openaiApiKey
      : settings.aiProvider === 'gemini'
        ? settings.geminiApiKey
        : settings.anthropicApiKey;

  const aiResult = await generateAIConversationReply(
    {
      siteName: site.name,
      knowledgeBase: site.knowledgeBase || '',
      brandVoice: site.brandVoice,
      productSummary: site.productSummary,
      deliveryPolicy: site.deliveryPolicy,
      returnPolicy: site.returnPolicy,
      paymentPolicy: site.paymentPolicy,
      faqContent: site.faqContent,
      customerName: conv.customerName || latestCart?.customerName || '',
      cartTotal: latestCart?.cartTotal,
      currency: latestCart?.currency || 'INR',
      recoveryUrl: latestCart?.recoveryUrl || null,
      cartItems: (latestCart?.items || []).map((i) => ({
        name: i.name,
        quantity: i.quantity,
        price: i.price,
        productUrl: i.productUrl,
      })),
      maxDiscountPercent: site.maxDiscountPercent,
      allowFreeDelivery: site.allowFreeDelivery,
      history,
      latestCustomerMessage: msg.body,
      optOutKeywords: settings.optOutKeywords,
      handoffKeywords: settings.handoffKeywords,
    },
    {
      provider: settings.aiProvider,
      model: settings.aiModel,
      apiKey,
    }
  );

  // Instant opt-out handling always runs even during human takeover
  if (aiResult.action === 'opt_out') {
    await prisma.optOut.upsert({
      where: { siteId_phone: { siteId: site.id, phone } },
      create: {
        siteId: site.id,
        phone,
        keyword: aiResult.optOutKeyword || null,
        reason: `Customer replied: "${msg.body.slice(0, 120)}"`,
        source: 'whatsapp_reply',
      },
      update: {
        keyword: aiResult.optOutKeyword || null,
        reason: `Customer replied: "${msg.body.slice(0, 120)}"`,
      },
    });

    await prisma.cart.updateMany({
      where: { siteId: site.id, phone, status: { in: ['active', 'abandoned', 'recovering'] } },
      data: { status: 'opted_out' },
    });

    const cancelled = await cancelPendingMessagesForPhone(site.id, phone, 'Customer opted out');

    // Send confirmation reply (respecting sandbox mode)
    await sendOutboundDirect(site, account, conv.id, phone, aiResult.replyText, 'system', settings);

    await prisma.eventLog.create({
      data: {
        siteId: site.id,
        eventType: 'customer_opted_out',
        source: `${msg.provider}_webhook`,
        phone,
        payload: { keyword: aiResult.optOutKeyword, cancelledMessages: cancelled },
      },
    });

    return { handled: true, action: 'opt_out', cancelledMessages: cancelled };
  }

  // Stop AI replies when conversation is owned by a human agent
  if (conv.owner === 'human' || conv.aiPaused) {
    return { handled: true, action: 'stored_for_human' };
  }

  // Automatic professional handling for customer screenshots / images / PDFs:
  // Never let the LLM reply "I cannot view images" — acknowledge politely & hand off to a human agent.
  if (
    (msg.mediaType === 'image' || msg.mediaType === 'document' || resolvedMediaUrl) &&
    msg.mediaType !== 'audio' &&
    msg.mediaType !== 'video' &&
    msg.mediaType !== 'sticker'
  ) {
    const proofReply =
      'Thank you! Humne aapka screenshot/file receive kar liya hai. Hum isko check kar rahe hain aur hamari team aapko jaldi reply karegi. Agar abhi tak apna User ID / registered mobile number nahi bheja hai, toh kripya share kar dijiye. 😊';

    await prisma.conversation.update({
      where: { id: conv.id },
      data: { owner: 'human', aiPaused: true },
    });

    await cancelPendingMessagesForPhone(site.id, phone, 'Customer sent image/document proof for human review');

    await prisma.handoff.create({
      data: {
        siteId: site.id,
        conversationId: conv.id,
        phone,
        reason: `Customer sent ${msg.mediaType === 'document' ? 'PDF/document' : 'screenshot/image'} — needs team review`,
        triggerType: 'media_proof',
        status: 'open',
      },
    });

    await prisma.alert.create({
      data: {
        siteId: site.id,
        whatsappAccountId: account.id,
        severity: 'warning',
        type: 'handoff_requested',
        title: `Proof / Screenshot received on ${site.name}`,
        message: `${conv.customerName || phone} sent a ${msg.mediaType || 'file'}. Check Shared Inbox.`,
      },
    });

    if (settings.teamAlertPhone && !site.sandboxMode) {
      const provider = getProviderForAccount(account);
      await provider
        .sendText({
          to: settings.teamAlertPhone,
          body: `[Pulse Alert - ${site.name}] ${conv.customerName || phone} sent a screenshot/document for review. Check Shared Inbox.`,
        })
        .catch((err) => logger.warn({ err: err?.message }, 'Failed to send team alert WhatsApp message'));
    }

    await sendOutboundDirect(site, account, conv.id, phone, proofReply, 'ai', settings);

    return {
      handled: true,
      action: 'media_handoff',
      replyText: proofReply,
    };
  }

  // Log every AI request & reply for review and quality tuning
  await prisma.aiLog.create({
    data: {
      siteId: site.id,
      conversationId: conv.id,
      cartId: latestCart?.id || null,
      provider: aiResult.provider,
      model: aiResult.model,
      systemPrompt: aiResult.systemPrompt,
      userMessage: msg.body,
      replyText: aiResult.replyText,
      confidence: aiResult.confidence,
      shouldHandoff: aiResult.shouldHandoff,
      handoffReason: aiResult.handoffReason || null,
      offeredDiscount: aiResult.offeredDiscountPercent ?? null,
      latencyMs: aiResult.latencyMs,
      inputTokens: aiResult.inputTokens ?? null,
      outputTokens: aiResult.outputTokens ?? null,
      error: aiResult.error || null,
    },
  });

  // Handle human handoff
  if (aiResult.shouldHandoff) {
    await prisma.conversation.update({
      where: { id: conv.id },
      data: { owner: 'human', aiPaused: true },
    });

    await cancelPendingMessagesForPhone(site.id, phone, 'Handed over to human agent');

    await prisma.handoff.create({
      data: {
        siteId: site.id,
        conversationId: conv.id,
        phone,
        reason: aiResult.handoffReason || 'Customer requires human assistance',
        triggerType: aiResult.handoffTriggerType || 'ai',
        status: 'open',
      },
    });

    await prisma.alert.create({
      data: {
        siteId: site.id,
        whatsappAccountId: account.id,
        severity: 'warning',
        type: 'handoff_requested',
        title: `Handoff needed on ${site.name}`,
        message: `${conv.customerName || phone}: ${aiResult.handoffReason || msg.body.slice(0, 100)}`,
      },
    });

    // Optional team alert WhatsApp notification
    if (settings.teamAlertPhone && !site.sandboxMode) {
      const provider = getProviderForAccount(account);
      await provider
        .sendText({
          to: settings.teamAlertPhone,
          body: `[Pulse Alert - ${site.name}] Human handoff needed for ${conv.customerName || phone}.\nReason: ${aiResult.handoffReason || 'Check inbox'}\nMessage: "${msg.body.slice(0, 160)}"`,
        })
        .catch((err) => logger.warn({ err: err?.message }, 'Failed to send team alert WhatsApp message'));
    }
  }

  // Send AI / handoff reply to customer
  await sendOutboundDirect(site, account, conv.id, phone, aiResult.replyText, 'ai', settings);

  return {
    handled: true,
    action: aiResult.shouldHandoff ? 'handoff' : 'replied',
    replyText: aiResult.replyText,
  };
}

async function sendOutboundDirect(
  site: any,
  account: any,
  conversationId: string,
  phone: string,
  body: string,
  senderType: 'ai' | 'system' | 'human',
  settings: any
) {
  const now = new Date();
  if (site.sandboxMode) {
    await prisma.message.create({
      data: {
        siteId: site.id,
        conversationId,
        whatsappAccountId: account.id,
        direction: 'outbound',
        senderType,
        provider: account.provider,
        body,
        status: 'sandbox',
        isSandbox: true,
        estimatedCost: 0,
      },
    });
    await prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: now, lastMessagePreview: body.slice(0, 120) },
    });
    return;
  }

  const provider = getProviderForAccount(account);
  const res = await provider.sendText({ to: phone, body });
  const cost =
    account.provider === 'cloud_api'
      ? settings.estimatedCostCloudApi
      : settings.estimatedCostEvolution;

  await prisma.message.create({
    data: {
      siteId: site.id,
      conversationId,
      whatsappAccountId: account.id,
      direction: 'outbound',
      senderType,
      provider: account.provider,
      providerMessageId: res.providerMessageId || null,
      body,
      status: res.success ? 'sent' : 'failed',
      error: res.error || null,
      estimatedCost: res.success ? cost : 0,
      isSandbox: false,
    },
  });

  await prisma.conversation.update({
    where: { id: conversationId },
    data: { lastMessageAt: now, lastMessagePreview: body.slice(0, 120) },
  });
}
