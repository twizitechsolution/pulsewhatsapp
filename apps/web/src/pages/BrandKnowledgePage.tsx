import { useEffect, useState } from 'react';
import { Save, Sparkles } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useToast } from '../components/ToastProvider';

export function BrandKnowledgePage() {
  const { toast } = useToast();
  const [sites, setSites] = useState<any[]>([]);
  const [siteId, setSiteId] = useState('');
  const [form, setForm] = useState({
    brandVoice: '',
    productSummary: '',
    deliveryPolicy: '',
    returnPolicy: '',
    paymentPolicy: '',
    faqContent: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch('/api/v1/sites').then((res) => {
      const list = res.sites || [];
      setSites(list);
      if (list[0]) {
        setSiteId(list[0].id);
        setForm({
          brandVoice: list[0].brandVoice || '',
          productSummary: list[0].productSummary || '',
          deliveryPolicy: list[0].deliveryPolicy || '',
          returnPolicy: list[0].returnPolicy || '',
          paymentPolicy: list[0].paymentPolicy || '',
          faqContent: list[0].faqContent || '',
        });
      }
    });
  }, []);

  const selectSite = (id: string) => {
    setSiteId(id);
    const s = sites.find((x) => x.id === id);
    if (s) {
      setForm({
        brandVoice: s.brandVoice || '',
        productSummary: s.productSummary || '',
        deliveryPolicy: s.deliveryPolicy || '',
        returnPolicy: s.returnPolicy || '',
        paymentPolicy: s.paymentPolicy || '',
        faqContent: s.faqContent || '',
      });
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/v1/sites/${siteId}`, { method: 'PATCH', body: JSON.stringify(form) });
      setSites((prev) => prev.map((s) => (s.id === siteId ? { ...s, ...form } : s)));
      toast('Brand & AI knowledge updated');
    } finally {
      setSaving(false);
    }
  };

  const fields = [
    { key: 'brandVoice', label: 'Brand Voice & Tone', hint: 'How the AI should sound (warm, concise, formal, Hinglish).' },
    { key: 'productSummary', label: 'Product Catalog Summary', hint: 'Key categories, materials, price ranges & bestsellers.' },
    { key: 'deliveryPolicy', label: 'Delivery Policy', hint: 'Dispatch SLA, courier timelines & free shipping thresholds.' },
    { key: 'returnPolicy', label: 'Return & Exchange Policy', hint: 'Return window, condition requirements & refund rules.' },
    { key: 'paymentPolicy', label: 'Payment Policy', hint: 'UPI, cards, net banking & Cash on Delivery availability.' },
    { key: 'faqContent', label: 'Frequently Asked Questions', hint: 'Exact Q&A pairs to prevent hallucinations.' },
  ] as const;

  return (
    <form onSubmit={save} className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--pw-ink)]">Brand &amp; Knowledge</h1>
          <p className="mt-1 text-sm text-[var(--pw-muted)]">
            These facts ground every AI reply so it never invents prices, delivery dates, or policies.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select className="input h-9 w-52 py-1.5 text-xs" value={siteId} onChange={(e) => selectSite(e.target.value)}>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button type="submit" disabled={saving || !siteId} className="btn-primary h-9">
            <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Save Knowledge'}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2.5 rounded-xl border border-[var(--pw-accent-border)] bg-[var(--pw-accent-soft)] px-4 py-3 text-xs text-[var(--pw-ink)]">
        <Sparkles className="h-4 w-4 shrink-0 text-[var(--pw-accent)]" />
        <span>
          If a customer asks something outside these fields, Pulse AI automatically hands the chat to your team instead of guessing.
        </span>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {fields.map(({ key, label, hint }) => (
          <div key={key} className="card p-5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-[var(--pw-ink)]">{label}</label>
              <span className="text-[10.5px] font-medium text-[var(--pw-muted)] tabular-nums">
                {(form[key] || '').length} chars
              </span>
            </div>
            <p className="text-xs text-[var(--pw-muted)]">{hint}</p>
            <textarea
              className="input text-xs leading-relaxed"
              rows={4}
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            />
          </div>
        ))}
      </div>
    </form>
  );
}
