/**
 * Message template personalization and variant randomization.
 */

export interface TemplateVariables {
  customer_name?: string;
  product_name?: string;
  cart_total?: string | number;
  currency?: string;
  recovery_url?: string;
  discount_code?: string;
  site_name?: string;
  item_count?: number;
}

export function renderTemplate(template: string, vars: TemplateVariables): string {
  const safeName = vars.customer_name?.trim() || 'there';
  const safeProduct = vars.product_name?.trim() || 'your items';
  const currency = vars.currency || 'INR';
  const currencySymbol = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : `${currency} `;
  const formattedTotal =
    vars.cart_total !== undefined && vars.cart_total !== null
      ? `${currencySymbol}${Number(vars.cart_total).toLocaleString('en-IN')}`
      : '';

  const map: Record<string, string> = {
    customer_name: safeName,
    first_name: safeName.split(/\s+/)[0] || 'there',
    product_name: safeProduct,
    cart_total: formattedTotal,
    currency,
    recovery_url: vars.recovery_url || '',
    discount_code: vars.discount_code || '',
    site_name: vars.site_name || '',
    item_count: vars.item_count !== undefined ? String(vars.item_count) : '1',
  };

  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const normalized = key.toLowerCase();
    return map[normalized] !== undefined ? map[normalized] : '';
  }).replace(/\n{3,}/g, '\n\n').trim();
}

export function pickVariant(variants: string[], seedIndex?: number): string {
  const valid = variants.map((v) => v.trim()).filter(Boolean);
  if (valid.length === 0) return '';
  if (valid.length === 1) return valid[0];
  if (seedIndex !== undefined && seedIndex >= 0) {
    return valid[seedIndex % valid.length];
  }
  const idx = Math.floor(Math.random() * valid.length);
  return valid[idx];
}
