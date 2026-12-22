import { useEffect, useState } from 'react';
import { Check, Code2, Copy, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../api/client';
import { Badge } from '../components/Badge';
import { useToast } from '../components/ToastProvider';

export function IntegrationPage() {
  const { toast } = useToast();
  const [sites, setSites] = useState<any[]>([]);
  const [siteId, setSiteId] = useState('');
  const [tab, setTab] = useState<'node' | 'curl' | 'order'>('node');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch('/api/v1/sites').then((res) => {
      const list = res.sites || [];
      setSites(list);
      if (list[0]) setSiteId(list[0].id);
    });
  }, []);

  const baseUrl = window.location.origin;
  const activeSite = sites.find((s) => s.id === siteId);

  const nodeSnippet = `import crypto from 'crypto';

const PULSE_URL = '${baseUrl}';
const PULSE_API_KEY = process.env.PULSE_API_KEY!;   // Prefix: ${activeSite?.apiKeyPrefix || 'pw_live_...'}
const PULSE_SECRET = process.env.PULSE_SECRET!;     // From Sites -> Create/Rotate

async function sendToPulse(path: string, body: Record<string, unknown>) {
  const rawBody = JSON.stringify(body);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = crypto
    .createHmac('sha256', PULSE_SECRET)
    .update(\`\${timestamp}.\${rawBody}\`)
    .digest('hex');

  const res = await fetch(\`\${PULSE_URL}\${path}\`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': PULSE_API_KEY,
      'X-Timestamp': timestamp,
      'X-Signature': signature,
    },
    body: rawBody,
  });

  if (!res.ok) throw new Error(\`Pulse error \${res.status}: \${await res.text()}\`);
  return res.json();
}

// 1. Call when cart updates or checkout starts
await sendToPulse('/api/v1/ingest/cart', {
  externalCartId: 'cart_10042',
  customerName: 'Aarav Sharma',
  phone: '+919876543210',
  items: [{ name: 'Organic Cotton Kurta', quantity: 1, price: 1499 }],
  cartTotal: 1499,
  currency: 'INR',
  recoveryUrl: 'https://${activeSite?.domain || 'yourstore.com'}/cart/recover/10042',
  whatsappConsent: true,
});`;

  const orderSnippet = `// 2. Call immediately when the customer completes payment
// Stops ALL pending WhatsApp reminders for this cart automatically.
await sendToPulse('/api/v1/ingest/order-complete', {
  externalCartId: 'cart_10042',
  externalOrderId: 'ORD_98211',
  orderTotal: 1499,
});`;

  const curlSnippet = `TS=$(date +%s)
BODY='{"externalCartId":"cart_10042","customerName":"Aarav","phone":"9876543210","items":[{"name":"Cotton Kurta","quantity":1,"price":1499}],"cartTotal":1499,"currency":"INR","whatsappConsent":true}'
SIG=$(printf "%s.%s" "$TS" "$BODY" | openssl dgst -sha256 -hmac "$PULSE_SECRET" | awk '{print $2}')

curl -X POST "${baseUrl}/api/v1/ingest/cart" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: $PULSE_API_KEY" \\
  -H "X-Timestamp: $TS" \\
  -H "X-Signature: $SIG" \\
  -d "$BODY"`;

  const activeCode = tab === 'node' ? nodeSnippet : tab === 'order' ? orderSnippet : curlSnippet;

  const copyCode = () => {
    navigator.clipboard.writeText(activeCode);
    setCopied(true);
    toast('Snippet copied to clipboard');
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--pw-ink)]">Integration Guide</h1>
          <p className="mt-1 text-sm text-[var(--pw-muted)]">
            Connect any custom website in under 15 minutes using HMAC-signed REST API calls.
          </p>
        </div>
        <select className="input h-9 w-56 py-1.5 text-xs" value={siteId} onChange={(e) => setSiteId(e.target.value)}>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="card p-4 space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--pw-muted)]">Endpoint Base URL</div>
          <div className="font-mono text-xs font-semibold text-[var(--pw-ink)] break-all">{baseUrl}</div>
        </div>
        <div className="card p-4 space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--pw-muted)]">Selected Site Key Prefix</div>
          <div className="font-mono text-xs font-semibold text-[var(--pw-accent)]">{activeSite?.apiKeyPrefix || '—'}...</div>
        </div>
        <div className="card p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--pw-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--pw-accent)]" /> Replay Protection
          </div>
          <div className="text-xs font-semibold text-[var(--pw-ink)]">HMAC-SHA256 (±5 min timestamp window)</div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            {[
              { id: 'node', label: 'Node.js / Cart Sync' },
              { id: 'order', label: 'Order Complete' },
              { id: 'curl', label: 'cURL Test' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id as any)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === t.id
                    ? 'bg-[var(--pw-surface)] text-[var(--pw-ink)] shadow-sm border border-[var(--pw-border)]'
                    : 'text-[var(--pw-muted)] hover:text-[var(--pw-ink)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button onClick={copyCode} className="btn-secondary py-1.5 text-xs">
            {copied ? <Check className="h-3.5 w-3.5 text-[var(--pw-success)]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy snippet'}
          </button>
        </div>

        <pre className="overflow-x-auto bg-[#0d1117] p-5 text-xs leading-relaxed text-emerald-100 font-mono">
          <code>{activeCode}</code>
        </pre>
      </div>

      <div className="card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--pw-accent-soft)] text-[var(--pw-accent)]">
            <Code2 className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-[var(--pw-ink)]">Need Pull Mode instead of Webhooks?</div>
            <div className="text-xs text-[var(--pw-muted)]">
              Go to Sites → Edit → switch Integration Mode to <strong>Pull</strong> and point to any read-only JSON endpoint.
            </div>
          </div>
        </div>
        <Badge variant="emerald">Consent enforced automatically</Badge>
      </div>
    </div>
  );
}
