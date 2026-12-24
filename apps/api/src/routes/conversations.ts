import { Router } from 'express';
import { prisma } from '@pulse/db';
import { replyMessageSchema } from '@pulse/shared';
import { requireAuth } from '../middleware/auth';
import { getProviderForAccount } from '../services/account-service';
import { getResolvedSettings } from '../services/settings-service';

export const conversationsRouter = Router();
conversationsRouter.use(requireAuth);

conversationsRouter.get('/', async (req, res, next) => {
  try {
    const { siteId, owner, search } = req.query as Record<string, string>;
    const where: any = {};
    if (siteId) where.siteId = siteId;
    if (owner === 'ai' || owner === 'human') where.owner = owner;
    if (search) {
      where.OR = [
        { customerName: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search } },
        { lastMessagePreview: { contains: search, mode: 'insensitive' } },
      ];
    }

    const conversations = await prisma.conversation.findMany({
      where,
      include: {
        site: { select: { id: true, name: true, sandboxMode: true } },
        cart: { select: { id: true, status: true, cartTotal: true, currency: true, recoveryUrl: true } },
        handoffs: { where: { status: 'open' }, take: 1, orderBy: { createdAt: 'desc' } },
      },
      orderBy: [
        { lastMessageAt: { sort: 'desc', nulls: 'last' } },
        { updatedAt: 'desc' },
      ],
      take: 200,
    });

    res.json({ conversations });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.get('/:id', async (req, res, next) => {
  try {
    const conversation = await prisma.conversation.findUnique({
      where: { id: req.params.id },
      include: {
        site: {
          include: { accountMapping: { include: { whatsappAccount: true } } },
        },
        cart: { include: { items: true } },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { agentUser: { select: { id: true, name: true, email: true } } },
        },
        handoffs: { orderBy: { createdAt: 'desc' } },
        aiLogs: { orderBy: { createdAt: 'desc' }, take: 15 },
      },
    });
    if (!conversation) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }

    // Clear unread count when agent opens thread
    if (conversation.unreadCount > 0) {
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { unreadCount: 0 },
      });
    }

    res.json({ conversation });
  } catch (err) {
    next(err);
  }
});

// Human agent sends a reply — automatically takes over from AI so AI stays silent
conversationsRouter.post('/:id/reply', async (req, res, next) => {
  try {
    const parsed = replyMessageSchema.parse(req.body);
    const conv = await prisma.conversation.findUnique({
      where: { id: req.params.id },
      include: {
        site: { include: { accountMapping: { include: { whatsappAccount: true } } } },
      },
    });
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }

    const account = conv.site.accountMapping?.whatsappAccount;
    const settings = await getResolvedSettings();
    const now = new Date();

    let sendStatus = 'sandbox';
    let providerMsgId: string | null = null;
    let errorMsg: string | null = null;
    let cost = 0;

    if (!conv.site.sandboxMode) {
      if (!account) {
        res.status(400).json({ error: 'No WhatsApp account linked to this site' });
        return;
      }
      const provider = getProviderForAccount(account);
      const result = await provider.sendText({ to: conv.phone, body: parsed.body });
      sendStatus = result.success ? 'sent' : 'failed';
      providerMsgId = result.providerMessageId || null;
      errorMsg = result.error || null;
      cost = result.success
        ? account.provider === 'cloud_api'
          ? settings.estimatedCostCloudApi
          : settings.estimatedCostEvolution
        : 0;
    }

    const [message] = await prisma.$transaction([
      prisma.message.create({
        data: {
          siteId: conv.siteId,
          conversationId: conv.id,
          whatsappAccountId: account?.id || null,
          agentUserId: req.user!.id,
          direction: 'outbound',
          senderType: 'human',
          provider: account?.provider || null,
          providerMessageId: providerMsgId,
          body: parsed.body,
          status: sendStatus,
          error: errorMsg,
          estimatedCost: cost,
          isSandbox: conv.site.sandboxMode,
        },
      }),
      prisma.conversation.update({
        where: { id: conv.id },
        data: {
          owner: 'human',
          aiPaused: true,
          lastMessageAt: now,
          lastMessagePreview: parsed.body.slice(0, 120),
          unreadCount: 0,
        },
      }),
    ]);

    res.status(sendStatus === 'failed' ? 502 : 201).json({ message });
  } catch (err) {
    next(err);
  }
});

// Take over conversation from AI
conversationsRouter.post('/:id/takeover', async (req, res, next) => {
  try {
    const conv = await prisma.conversation.update({
      where: { id: req.params.id },
      data: { owner: 'human', aiPaused: true },
    });
    await prisma.handoff.create({
      data: {
        siteId: conv.siteId,
        conversationId: conv.id,
        phone: conv.phone,
        reason: `Taken over by ${req.user!.name}`,
        triggerType: 'manual',
        status: 'open',
      },
    });
    res.json({ conversation: conv });
  } catch (err) {
    next(err);
  }
});

// Hand conversation back to AI
conversationsRouter.post('/:id/handback', async (req, res, next) => {
  try {
    const conv = await prisma.conversation.update({
      where: { id: req.params.id },
      data: { owner: 'ai', aiPaused: false },
    });
    await prisma.handoff.updateMany({
      where: { conversationId: conv.id, status: 'open' },
      data: { status: 'resolved', resolvedById: req.user!.id, resolvedAt: new Date() },
    });
    res.json({ conversation: conv });
  } catch (err) {
    next(err);
  }
});
