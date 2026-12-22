import { Router } from 'express';
import { prisma } from '@pulse/db';
import { renderTemplate, updateSequenceSchema } from '@pulse/shared';
import { requireAuth, requireRole } from '../middleware/auth';

export const sequencesRouter = Router();
sequencesRouter.use(requireAuth);

sequencesRouter.get('/site/:siteId', async (req, res, next) => {
  try {
    const sequence = await prisma.sequence.findFirst({
      where: { siteId: req.params.siteId },
      include: { steps: { orderBy: { stepOrder: 'asc' } } },
    });
    if (!sequence) {
      res.status(404).json({ error: 'Sequence not found for site' });
      return;
    }
    res.json({ sequence });
  } catch (err) {
    next(err);
  }
});

sequencesRouter.put('/site/:siteId', requireRole('admin'), async (req, res, next) => {
  try {
    const siteId = String(req.params.siteId);
    const data = updateSequenceSchema.parse(req.body);

    const site = await prisma.site.findUnique({ where: { id: siteId } });
    if (!site) {
      res.status(404).json({ error: 'Site not found' });
      return;
    }

    // Validate discount caps on every step
    for (const step of data.steps) {
      if (step.discountPercent && step.discountPercent > site.maxDiscountPercent) {
        res.status(400).json({
          error: `Step "${step.name}" discount (${step.discountPercent}%) exceeds site limit (${site.maxDiscountPercent}%)`,
        });
        return;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      let seq = await tx.sequence.findFirst({ where: { siteId } });
      if (!seq) {
        seq = await tx.sequence.create({
          data: { siteId, name: data.name || 'Default Cart Recovery', isActive: data.isActive ?? true },
        });
      } else {
        seq = await tx.sequence.update({
          where: { id: seq.id },
          data: { name: data.name ?? seq.name, isActive: data.isActive ?? seq.isActive },
        });
      }

      await tx.sequenceStep.deleteMany({ where: { sequenceId: seq.id } });
      for (const s of data.steps) {
        await tx.sequenceStep.create({
          data: {
            siteId,
            sequenceId: seq.id,
            stepOrder: s.stepOrder,
            name: s.name,
            delayMinutes: s.delayMinutes,
            variants: s.variants,
            imageUrl: s.imageUrl || null,
            discountCode: s.discountCode || null,
            discountPercent: s.discountPercent ?? null,
            freeDelivery: s.freeDelivery,
            templateName: s.templateName || null,
            templateLanguage: s.templateLanguage || 'en',
            templateParams: s.templateParams || ['customer_name', 'product_name', 'recovery_url'],
            isActive: s.isActive,
          },
        });
      }

      return tx.sequence.findUnique({
        where: { id: seq.id },
        include: { steps: { orderBy: { stepOrder: 'asc' } } },
      });
    });

    res.json({ sequence: updated });
  } catch (err) {
    next(err);
  }
});

sequencesRouter.post('/preview', async (req, res) => {
  const { template, sampleData } = req.body || {};
  const preview = renderTemplate(String(template || ''), {
    customer_name: sampleData?.customerName || 'Aarav Sharma',
    product_name: sampleData?.productName || 'Organic Cotton Kurta',
    cart_total: sampleData?.cartTotal ?? 1899,
    currency: sampleData?.currency || 'INR',
    recovery_url: sampleData?.recoveryUrl || 'https://example.com/cart/recover?token=abc',
    discount_code: sampleData?.discountCode || 'SAVE5',
    site_name: sampleData?.siteName || 'Your Store',
  });
  res.json({ preview });
});
