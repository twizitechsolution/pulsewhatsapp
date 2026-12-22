import { prisma } from '@pulse/db';
import {
  DEFAULT_PULL_FIELD_MAPPING,
  decryptSecret,
  type PullFieldMapping,
} from '@pulse/shared';
import { env, logger } from '../config/env';
import { markOrderCompleted, upsertCartEvent } from './cart-service';

function getByPath(obj: any, path?: string): any {
  if (!obj || !path) return undefined;
  return path.split('.').reduce((acc, part) => (acc != null ? acc[part] : undefined), obj);
}

/**
 * Pulls carts and completed orders from a site's read-only API URL
 * using the site's configurable field mapping.
 */
export async function pullSiteCarts(siteId: string): Promise<{
  fetched: number;
  upserted: number;
  completed: number;
  errors: number;
}> {
  const site = await prisma.site.findUnique({ where: { id: siteId } });
  if (!site || site.integrationMode !== 'pull' || !site.pullApiUrl) {
    return { fetched: 0, upserted: 0, completed: 0, errors: 0 };
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (site.pullAuthHeaderEnc) {
    try {
      const authVal = decryptSecret(site.pullAuthHeaderEnc, env.ENCRYPTION_KEY);
      if (authVal.includes(':')) {
        const idx = authVal.indexOf(':');
        headers[authVal.slice(0, idx).trim()] = authVal.slice(idx + 1).trim();
      } else {
        headers.Authorization = authVal;
      }
    } catch {
      logger.warn({ siteId }, 'Could not decrypt pullAuthHeader');
    }
  }

  const mapping: PullFieldMapping = {
    ...DEFAULT_PULL_FIELD_MAPPING,
    ...((site.pullFieldMapping as Record<string, string> | null) || {}),
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  let payload: any;
  try {
    const res = await fetch(site.pullApiUrl, { headers, signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Pull API returned HTTP ${res.status}`);
    }
    payload = await res.json();
  } finally {
    clearTimeout(timeout);
  }

  const rows: any[] = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.carts)
      ? payload.carts
      : Array.isArray(payload?.data)
        ? payload.data
        : [];

  let upserted = 0;
  let completed = 0;
  let errors = 0;

  for (const row of rows) {
    try {
      const externalCartId = String(getByPath(row, mapping.externalCartId) ?? '');
      const statusVal = String(getByPath(row, mapping.status) ?? '').toLowerCase();
      const completedVal = String(mapping.completedValue || 'completed').toLowerCase();

      if (statusVal && statusVal === completedVal) {
        await markOrderCompleted(
          site.id,
          {
            externalCartId: externalCartId || undefined,
            phone: getByPath(row, mapping.phone),
            orderTotal: Number(getByPath(row, mapping.cartTotal) ?? 0),
          },
          'pull_sync'
        );
        completed++;
        continue;
      }

      const rawItems = getByPath(row, mapping.items);
      const items = Array.isArray(rawItems)
        ? rawItems.map((it: any) => ({
            name: String(getByPath(it, mapping.itemName) || 'Item'),
            quantity: Number(getByPath(it, mapping.itemQuantity) || 1),
            price: Number(getByPath(it, mapping.itemPrice) || 0),
            imageUrl: getByPath(it, mapping.itemImageUrl) || undefined,
            productUrl: getByPath(it, mapping.itemProductUrl) || undefined,
          }))
        : [{ name: 'Cart Item', quantity: 1, price: Number(getByPath(row, mapping.cartTotal) || 0) }];

      await upsertCartEvent(
        site.id,
        {
          externalCartId: externalCartId || `pull_${Date.now()}_${Math.random()}`,
          customerName: String(getByPath(row, mapping.customerName) || ''),
          phone: String(getByPath(row, mapping.phone) || ''),
          email: getByPath(row, mapping.email) || undefined,
          items,
          cartTotal: Number(getByPath(row, mapping.cartTotal) || 0),
          currency: String(getByPath(row, mapping.currency) || 'INR'),
          recoveryUrl: getByPath(row, mapping.recoveryUrl) || undefined,
          whatsappConsent: Boolean(getByPath(row, mapping.whatsappConsent)),
        },
        'pull_sync'
      );
      upserted++;
    } catch (err: any) {
      errors++;
      logger.warn({ siteId, err: err?.message }, 'Failed to process pulled cart row');
    }
  }

  await prisma.site.update({
    where: { id: site.id },
    data: { lastPulledAt: new Date() },
  });

  await prisma.eventLog.create({
    data: {
      siteId: site.id,
      eventType: 'pull_sync_completed',
      source: 'pull_sync',
      payload: { fetched: rows.length, upserted, completed, errors },
      status: errors > 0 ? 'warning' : 'ok',
    },
  });

  return { fetched: rows.length, upserted, completed, errors };
}
