import { Router } from 'express';
import { completeOrderSchema, upsertCartSchema } from '@pulse/shared';
import { publicRateLimiter } from '../middleware/errorHandler';
import { requireSiteHmac } from '../middleware/hmac';
import { markOrderCompleted, upsertCartEvent } from '../services/cart-service';

export const ingestRouter = Router();
ingestRouter.use(publicRateLimiter);
ingestRouter.use(requireSiteHmac);

ingestRouter.post('/cart', async (req, res, next) => {
  try {
    const payload = upsertCartSchema.parse(req.body);
    const result = await upsertCartEvent(req.site.id, payload, 'push_api');
    res.status(result.ignored ? 200 : 201).json({
      success: true,
      cartId: result.cart.id,
      status: result.cart.status,
      ignored: result.ignored,
      reason: result.reason,
    });
  } catch (err) {
    next(err);
  }
});

ingestRouter.post('/order-complete', async (req, res, next) => {
  try {
    const payload = completeOrderSchema.parse(req.body);
    const result = await markOrderCompleted(req.site.id, payload, 'push_api');
    res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    next(err);
  }
});
