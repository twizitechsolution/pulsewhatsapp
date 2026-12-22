# Connecting a New Website to Pulse WhatsApp (< 1 Hour)

## 1. Create a Site in the Admin Dashboard
1. Log in to Pulse WhatsApp → **Sites** → **Add Site**.
2. Enter your site name, domain, abandonment timeout (default `30` min), allowed sending hours (default `09:00–21:00 Asia/Kolkata`), and link a WhatsApp account.
3. Save the generated **API Key** (`X-API-Key`) and **Webhook Secret** (`whsec_...`) immediately — the API key is only shown once.
4. Keep **Sandbox Mode** ON until you finish testing, then switch it OFF for live customers.

## 2. Node.js / TypeScript Copy-Paste Snippet (Push Mode — Recommended)

```ts
import crypto from 'crypto';

const PULSE_URL = process.env.PULSE_URL!;           // e.g. https://pulse.yourdomain.com
const PULSE_API_KEY = process.env.PULSE_API_KEY!;   // pw_live_...
const PULSE_SECRET = process.env.PULSE_SECRET!;     // whsec_...

async function sendToPulse(path: string, body: Record<string, unknown>) {
  const rawBody = JSON.stringify(body);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = crypto
    .createHmac('sha256', PULSE_SECRET)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  const res = await fetch(`${PULSE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': PULSE_API_KEY,
      'X-Timestamp': timestamp,
      'X-Signature': signature,
    },
    body: rawBody,
  });

  if (!res.ok) {
    throw new Error(`Pulse API error (${res.status}): ${await res.text()}`);
  }
  return res.json();
}

// Call whenever cart changes or checkout starts:
export async function syncAbandonedCart(cart: {
  id: string;
  customerName: string;
  phone: string;
  email?: string;
  items: { name: string; quantity: number; price: number; imageUrl?: string; productUrl?: string }[];
  total: number;
  recoveryUrl: string;
  whatsappConsent: boolean;
}) {
  return sendToPulse('/api/v1/ingest/cart', {
    externalCartId: cart.id,
    customerName: cart.customerName,
    phone: cart.phone,
    email: cart.email,
    items: cart.items,
    cartTotal: cart.total,
    currency: 'INR',
    recoveryUrl: cart.recoveryUrl,
    whatsappConsent: cart.whatsappConsent,
  });
}

// Call immediately when an order is completed (stops all pending WhatsApp messages):
export async function markPulseOrderComplete(cartId: string, orderId: string, orderTotal: number) {
  return sendToPulse('/api/v1/ingest/order-complete', {
    externalCartId: cartId,
    externalOrderId: orderId,
    orderTotal,
  });
}
```

## 3. Security Rules
- **Replay Protection**: Requests with `X-Timestamp` older than ±5 minutes are rejected with `401`.
- **Consent Gate**: Always pass `whatsappConsent: true` only when the customer explicitly opted in at checkout/cart.
- **Data Deletion Request**: Admins can delete all data for a customer phone number via `DELETE /api/v1/sites/:siteId/customers/:phone`.

## 4. Pull Mode (Alternative)
If your site cannot send webhooks:
1. Expose a read-only JSON endpoint returning `{ "carts": [ ... ] }`.
2. Switch the site's **Integration Mode** to `pull`, enter the URL and optional auth header, and configure field mapping if your JSON keys differ from the defaults (`id`, `customer_name`, `phone`, `items`, `total`, `recovery_url`, `whatsapp_consent`, `status`).
