import { useEffect, useState } from 'react';
import { CheckCheck, Eye, Plus, Save, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useToast } from '../components/ToastProvider';

export function SequencesPage() {
  const { toast } = useToast();
  const [sites, setSites] = useState<any[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState('');
  const [steps, setSteps] = useState<any[]>([]);
  const [preview, setPreview] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch('/api/v1/sites').then((res) => {
      const list = res.sites || [];
      setSites(list);
      if (list[0]) setSelectedSiteId(list[0].id);
    });
  }, []);

  useEffect(() => {
    if (!selectedSiteId) return;
    apiFetch(`/api/v1/sequences/site/${selectedSiteId}`).then((res) => {
      setSteps(res.sequence?.steps || []);
      if (res.sequence?.steps?.[0]?.variants?.[0]) {
        updatePreview(res.sequence.steps[0].variants[0], res.sequence.steps[0].discountCode);
      }
    }).catch(() => setSteps([]));
  }, [selectedSiteId]);

  const updatePreview = async (template: string, discountCode?: string) => {
    const res = await apiFetch('/api/v1/sequences/preview', {
      method: 'POST',
      body: JSON.stringify({
        template,
        sampleData: {
          customerName: 'Aarav Sharma',
          productName: 'Handloom Cotton Kurta',
          cartTotal: 1899,
          discountCode: discountCode || 'SAVE5',
          siteName: sites.find((s) => s.id === selectedSiteId)?.name || 'Your Store',
        },
      }),
    });
    setPreview(res.preview);
  };

  const updateStep = (idx: number, patch: any) => {
    setSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const addStep = () => {
    setSteps((prev) => [
      ...prev,
      {
        stepOrder: prev.length + 1,
        name: `Follow-up ${prev.length + 1}`,
        delayMinutes: 1440,
        variants: ['Hi {{first_name}}, your {{product_name}} is still in your cart: {{recovery_url}}'],
        templateName: '',
        templateLanguage: 'en',
        templateParams: ['customer_name', 'product_name', 'recovery_url'],
        freeDelivery: false,
        isActive: true,
      },
    ]);
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        steps: steps.map((s, idx) => ({
          stepOrder: idx + 1,
          name: s.name,
          delayMinutes: Number(s.delayMinutes),
          variants: (s.variants || []).map((v: string) => v.trim()).filter(Boolean),
          imageUrl: s.imageUrl || null,
          discountCode: s.discountCode || null,
          discountPercent: s.discountPercent ? Number(s.discountPercent) : null,
          freeDelivery: Boolean(s.freeDelivery),
          templateName: s.templateName || null,
          templateLanguage: s.templateLanguage || 'en',
          templateParams: Array.isArray(s.templateParams)
            ? s.templateParams.map((p: string) => String(p).trim()).filter(Boolean)
            : String(s.templateParams || '')
                .split(',')
                .map((p) => p.trim())
                .filter(Boolean),
          isActive: Boolean(s.isActive),
        })),
      };
      await apiFetch(`/api/v1/sequences/site/${selectedSiteId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      toast('Recovery sequence saved');
    } catch (err: any) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const activeSiteName = sites.find((s) => s.id === selectedSiteId)?.name || 'Your Store';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--pw-ink)]">Recovery Sequences</h1>
          <p className="mt-1 text-sm text-[var(--pw-muted)]">
            Configure timed follow-ups, randomized text variants, discounts, and Meta Cloud API template names.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="input h-9 w-52 py-1.5 text-xs" value={selectedSiteId} onChange={(e) => setSelectedSiteId(e.target.value)}>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button onClick={addStep} className="btn-secondary h-9"><Plus className="h-3.5 w-3.5" /> Add Step</button>
          <button onClick={save} disabled={saving} className="btn-primary h-9">
            <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Save Sequence'}
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {steps.map((step, idx) => (
            <div key={idx} className="card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--pw-accent)] text-xs font-extrabold text-white shadow-sm">
                    {idx + 1}
                  </span>
                  <input
                    className="input w-56 py-1.5 text-sm font-bold"
                    value={step.name}
                    onChange={(e) => updateStep(idx, { name: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--pw-ink-secondary)]">
                    <input type="checkbox" checked={step.isActive} onChange={(e) => updateStep(idx, { isActive: e.target.checked })} />
                    Active
                  </label>
                  <button
                    onClick={() => setSteps((p) => p.filter((_, i) => i !== idx))}
                    className="rounded-lg p-1.5 text-[var(--pw-muted)] hover:bg-[var(--pw-danger-soft)] hover:text-[var(--pw-danger)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div><label className="label">Delay (minutes)</label><input type="number" className="input text-xs" min={1} value={step.delayMinutes} onChange={(e) => updateStep(idx, { delayMinutes: e.target.value })} /></div>
                <div><label className="label">Discount Code</label><input className="input text-xs" placeholder="SAVE5" value={step.discountCode || ''} onChange={(e) => updateStep(idx, { discountCode: e.target.value })} /></div>
                <div><label className="label">Discount (%)</label><input type="number" className="input text-xs" min={0} max={100} value={step.discountPercent ?? ''} onChange={(e) => updateStep(idx, { discountPercent: e.target.value })} /></div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div><label className="label">Meta Template Name</label><input className="input text-xs font-mono" placeholder="order_reminder" value={step.templateName || ''} onChange={(e) => updateStep(idx, { templateName: e.target.value })} /></div>
                <div><label className="label">Template Language</label><input className="input text-xs font-mono" placeholder="en" value={step.templateLanguage || 'en'} onChange={(e) => updateStep(idx, { templateLanguage: e.target.value })} /></div>
                <div><label className="label">Header Image URL (optional)</label><input className="input text-xs" placeholder="https://..." value={step.imageUrl || ''} onChange={(e) => updateStep(idx, { imageUrl: e.target.value })} /></div>
              </div>

              <div>
                <label className="label">Template Variables (comma-separated, matches {'{{1}}'}, {'{{2}}'}, {'{{3}}'})</label>
                <input
                  className="input text-xs font-mono"
                  placeholder="customer_name, site_name, product_name"
                  value={Array.isArray(step.templateParams) ? step.templateParams.join(', ') : (step.templateParams || '')}
                  onChange={(e) => updateStep(idx, { templateParams: e.target.value })}
                />
                <p className="mt-1 text-[11px] text-[var(--pw-text-muted)]">
                  Available: <code>customer_name</code>, <code>first_name</code>, <code>site_name</code>, <code>product_name</code>, <code>cart_total</code>, <code>recovery_url</code>, <code>discount_code</code>
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="label mb-0">Message Variants (randomized anti-ban)</label>
                  <button
                    type="button"
                    onClick={() => updateStep(idx, { variants: [...(step.variants || []), ''] })}
                    className="text-xs font-bold text-[var(--pw-accent)] hover:underline"
                  >
                    + Add Variant
                  </button>
                </div>
                {(step.variants || []).map((v: string, vIdx: number) => (
                  <div key={vIdx} className="flex gap-2">
                    <textarea
                      rows={2}
                      className="input text-xs"
                      value={v}
                      onChange={(e) => {
                        const next = [...step.variants];
                        next[vIdx] = e.target.value;
                        updateStep(idx, { variants: next });
                      }}
                    />
                    <button
                      type="button"
                      title="Preview in phone"
                      onClick={() => updatePreview(v, step.discountCode)}
                      className="btn-secondary px-3"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Realistic WhatsApp Phone Mockup Preview */}
        <div className="space-y-4">
          <div className="card sticky top-20 overflow-hidden">
            <div className="flex items-center gap-2.5 bg-[#075e54] px-4 py-3 text-white">
              <img src="/brand-logo.svg" alt="Pulse WhatsApp" className="h-8 w-8 rounded-full ring-1 ring-white/30" />
              <div className="leading-tight">
                <div className="text-xs font-bold">{activeSiteName}</div>
                <div className="text-[10px] text-emerald-100">Business Account · Online</div>
              </div>
            </div>
            <div className="min-h-[260px] bg-[var(--pw-chat-bg)] p-4">
              <div className="ml-auto max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-[var(--pw-chat-out)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--pw-ink)] shadow-sm">
                {preview || 'Click the eye icon on any variant to preview it here.'}
                <div className="mt-1 flex items-center justify-end gap-1 text-[9px] text-[var(--pw-muted)]">
                  <span>11:42 AM</span>
                  <CheckCheck className="h-3 w-3 text-[#34b7f1]" />
                </div>
              </div>
            </div>
            <div className="border-t border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] p-3.5 text-[10.5px] text-[var(--pw-muted)]">
              <div className="mb-1 font-bold uppercase tracking-wide text-[var(--pw-ink)]">Template variables</div>
              <div className="font-mono leading-relaxed">
                {'{{first_name}} {{customer_name}} {{product_name}} {{cart_total}} {{recovery_url}} {{discount_code}} {{site_name}}'}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
