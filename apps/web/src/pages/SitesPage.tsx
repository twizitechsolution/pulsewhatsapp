import { useEffect, useState } from 'react';
import { Copy, Globe, KeyRound, Pause, Play, Plus, RefreshCw, Send, Trash2, X } from 'lucide-react';
import { apiFetch } from '../api/client';
import { Badge } from '../components/Badge';
import { useToast } from '../components/ToastProvider';

const emptyForm = {
  name: '',
  domain: '',
  integrationMode: 'push',
  abandonmentMinutes: 30,
  allowedStartHour: 9,
  allowedEndHour: 21,
  timezone: 'Asia/Kolkata',
  maxDiscountPercent: 10,
  allowFreeDelivery: true,
  sandboxMode: true,
  whatsappAccountId: '',
  pullApiUrl: '',
  pullAuthHeader: '',
  pullIntervalMinutes: 10,
};

export function SitesPage() {
  const { toast } = useToast();
  const [sites, setSites] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>(emptyForm);
  const [credentials, setCredentials] = useState<{ apiKey: string; webhookSecret: string } | null>(null);
  const [testSite, setTestSite] = useState<any>(null);
  const [testPhone, setTestPhone] = useState('');
  const [testMsg, setTestMsg] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    const [sRes, aRes] = await Promise.all([
      apiFetch('/api/v1/sites'),
      apiFetch('/api/v1/accounts'),
    ]);
    setSites(sRes.sites || []);
    setAccounts(aRes.accounts || []);
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setError('');
    setShowModal(true);
  };

  const openEdit = (site: any) => {
    setEditing(site);
    setForm({
      name: site.name,
      domain: site.domain,
      integrationMode: site.integrationMode,
      abandonmentMinutes: site.abandonmentMinutes,
      allowedStartHour: site.allowedStartHour,
      allowedEndHour: site.allowedEndHour,
      timezone: site.timezone,
      maxDiscountPercent: site.maxDiscountPercent,
      allowFreeDelivery: site.allowFreeDelivery,
      sandboxMode: site.sandboxMode,
      whatsappAccountId: site.whatsappAccountId || '',
      pullApiUrl: site.pullApiUrl || '',
      pullAuthHeader: '',
      pullIntervalMinutes: site.pullIntervalMinutes || 10,
    });
    setError('');
    setShowModal(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const payload = {
      ...form,
      abandonmentMinutes: Number(form.abandonmentMinutes),
      allowedStartHour: Number(form.allowedStartHour),
      allowedEndHour: Number(form.allowedEndHour),
      maxDiscountPercent: Number(form.maxDiscountPercent),
      pullIntervalMinutes: Number(form.pullIntervalMinutes),
      whatsappAccountId: form.whatsappAccountId || null,
      pullApiUrl: form.pullApiUrl || null,
      ...(form.pullAuthHeader ? { pullAuthHeader: form.pullAuthHeader } : {}),
    };
    try {
      if (editing) {
        await apiFetch(`/api/v1/sites/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        setShowModal(false);
        toast('Site updated successfully');
      } else {
        const res = await apiFetch('/api/v1/sites', { method: 'POST', body: JSON.stringify(payload) });
        setShowModal(false);
        setCredentials(res.credentials);
        toast('Site created — save your API credentials');
      }
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const toggleStatus = async (site: any) => {
    const next = site.status === 'active' ? 'paused' : 'active';
    await apiFetch(`/api/v1/sites/${site.id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) });
    toast(`${site.name} is now ${next}`, 'info');
    await load();
  };

  const rotateKeys = async (site: any) => {
    if (!confirm(`Rotate API key & webhook secret for "${site.name}"? Old keys stop working immediately.`)) return;
    const res = await apiFetch(`/api/v1/sites/${site.id}/rotate-keys`, { method: 'POST' });
    setCredentials(res.credentials);
    toast('API keys rotated');
    await load();
  };

  const deleteSite = async (site: any) => {
    if (!confirm(`Delete "${site.name}" and ALL its carts, conversations, and sequences?`)) return;
    await apiFetch(`/api/v1/sites/${site.id}`, { method: 'DELETE' });
    toast('Site deleted', 'info');
    await load();
  };

  const sendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch(`/api/v1/sites/${testSite.id}/test-message`, {
        method: 'POST',
        body: JSON.stringify({ phone: testPhone, message: testMsg || undefined }),
      });
      toast(`Test message sent to ${testPhone}`);
      setTestSite(null);
      setTestPhone('');
      setTestMsg('');
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--pw-ink)]">Connected Sites</h1>
          <p className="mt-1 text-sm text-[var(--pw-muted)]">
            Manage e-commerce tenants, HMAC credentials, IST sending windows, and linked WhatsApp numbers.
          </p>
        </div>
        <button onClick={openCreate} className="btn-primary h-9">
          <Plus className="h-4 w-4" /> Add Site
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {sites.map((site) => (
          <div key={site.id} className="card p-5 space-y-4 hover:border-[var(--pw-border-strong)]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--pw-accent-soft)] text-[var(--pw-accent)]">
                  <Globe className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[var(--pw-ink)]">{site.name}</h3>
                    <Badge dot variant={site.status === 'active' ? 'emerald' : 'amber'}>{site.status}</Badge>
                    {site.sandboxMode && <Badge variant="violet">Sandbox</Badge>}
                  </div>
                  <p className="text-xs text-[var(--pw-muted)]">{site.domain}</p>
                </div>
              </div>
              <span className="rounded-md border border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--pw-ink-secondary)]">
                {site.integrationMode}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] p-3.5 text-xs">
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--pw-muted)]">API Key Prefix</span>
                <div className="mt-0.5 font-mono font-semibold text-[var(--pw-ink)]">{site.apiKeyPrefix}...</div>
              </div>
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--pw-muted)]">WhatsApp Account</span>
                <div className="mt-0.5 font-semibold text-[var(--pw-ink)]">{site.whatsappAccount?.name || 'Not linked'}</div>
              </div>
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--pw-muted)]">Abandon Timeout</span>
                <div className="mt-0.5 font-semibold text-[var(--pw-ink)] tabular-nums">{site.abandonmentMinutes} min</div>
              </div>
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--pw-muted)]">Sending Hours ({site.timezone})</span>
                <div className="mt-0.5 font-semibold text-[var(--pw-ink)] tabular-nums">
                  {site.allowedStartHour}:00 – {site.allowedEndHour}:00
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button onClick={() => openEdit(site)} className="btn-secondary">Edit</button>
              <button onClick={() => toggleStatus(site)} className="btn-secondary">
                {site.status === 'active' ? <><Pause className="h-3.5 w-3.5" /> Pause</> : <><Play className="h-3.5 w-3.5" /> Resume</>}
              </button>
              <button onClick={() => { setError(''); setTestSite(site); }} className="btn-secondary">
                <Send className="h-3.5 w-3.5" /> Test Msg
              </button>
              <button onClick={() => rotateKeys(site)} className="btn-secondary">
                <KeyRound className="h-3.5 w-3.5" /> Rotate
              </button>
              {site.integrationMode === 'pull' && (
                <button
                  onClick={async () => {
                    await apiFetch(`/api/v1/sites/${site.id}/pull-now`, { method: 'POST' });
                    toast(`Pull sync triggered for ${site.name}`, 'info');
                  }}
                  className="btn-secondary"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Pull Now
                </button>
              )}
              <button
                onClick={() => deleteSite(site)}
                className="ml-auto rounded-lg p-2 text-[var(--pw-muted)] transition hover:bg-[var(--pw-danger-soft)] hover:text-[var(--pw-danger)]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]">
          <form onSubmit={save} className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[var(--pw-border)] bg-[var(--pw-surface)] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[var(--pw-ink)]">{editing ? 'Edit Site' : 'Add New Site'}</h2>
              <button type="button" onClick={() => setShowModal(false)} className="text-[var(--pw-muted)] hover:text-[var(--pw-ink)]"><X className="h-5 w-5" /></button>
            </div>
            {error && <div className="rounded-lg bg-[var(--pw-danger-soft)] p-3 text-xs font-medium text-[var(--pw-danger)]">{error}</div>}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Site Name</label>
                <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div>
                <label className="label">Domain</label>
                <input className="input" placeholder="shop.example.com" value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} required />
              </div>
              <div>
                <label className="label">Integration Mode</label>
                <select className="input" value={form.integrationMode} onChange={(e) => setForm({ ...form, integrationMode: e.target.value })}>
                  <option value="push">Push (REST API + HMAC)</option>
                  <option value="pull">Pull (Scheduled Polling)</option>
                </select>
              </div>
              <div>
                <label className="label">Linked WhatsApp Account</label>
                <select className="input" value={form.whatsappAccountId} onChange={(e) => setForm({ ...form, whatsappAccountId: e.target.value })}>
                  <option value="">— None —</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({a.provider})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Abandonment Timeout (min)</label>
                <input type="number" className="input" min={1} value={form.abandonmentMinutes} onChange={(e) => setForm({ ...form, abandonmentMinutes: e.target.value })} />
              </div>
              <div>
                <label className="label">Max Discount (%)</label>
                <input type="number" className="input" min={0} max={100} value={form.maxDiscountPercent} onChange={(e) => setForm({ ...form, maxDiscountPercent: e.target.value })} />
              </div>
              <div>
                <label className="label">Start Hour (0–23)</label>
                <input type="number" className="input" min={0} max={23} value={form.allowedStartHour} onChange={(e) => setForm({ ...form, allowedStartHour: e.target.value })} />
              </div>
              <div>
                <label className="label">End Hour (1–24)</label>
                <input type="number" className="input" min={1} max={24} value={form.allowedEndHour} onChange={(e) => setForm({ ...form, allowedEndHour: e.target.value })} />
              </div>
              <div>
                <label className="label">Timezone</label>
                <input className="input" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} />
              </div>
              <div className="flex items-center gap-4 pt-5 text-xs font-medium text-[var(--pw-ink-secondary)]">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.sandboxMode} onChange={(e) => setForm({ ...form, sandboxMode: e.target.checked })} />
                  Sandbox mode
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.allowFreeDelivery} onChange={(e) => setForm({ ...form, allowFreeDelivery: e.target.checked })} />
                  Free delivery
                </label>
              </div>
            </div>

            {form.integrationMode === 'pull' && (
              <div className="space-y-3 rounded-xl border border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] p-4">
                <div className="text-xs font-bold text-[var(--pw-ink)]">Pull Mode Configuration</div>
                <div>
                  <label className="label">Read-only Carts API URL</label>
                  <input className="input" placeholder="https://yourstore.com/api/carts" value={form.pullApiUrl} onChange={(e) => setForm({ ...form, pullApiUrl: e.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">Auth Header (optional)</label>
                    <input className="input" placeholder="Bearer xxx" value={form.pullAuthHeader} onChange={(e) => setForm({ ...form, pullAuthHeader: e.target.value })} />
                  </div>
                  <div>
                    <label className="label">Poll Interval (min)</label>
                    <input type="number" className="input" min={1} value={form.pullIntervalMinutes} onChange={(e) => setForm({ ...form, pullIntervalMinutes: e.target.value })} />
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary">{editing ? 'Save Changes' : 'Create Site'}</button>
            </div>
          </form>
        </div>
      )}

      {/* One-time credentials reveal */}
      {credentials && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--pw-border)] bg-[var(--pw-surface)] p-6 shadow-2xl space-y-4">
            <h2 className="text-lg font-extrabold text-[var(--pw-ink)]">Save Your Site Credentials</h2>
            <p className="rounded-xl border border-amber-300/60 bg-[var(--pw-warning-soft)] p-3 text-xs font-medium text-[var(--pw-warning)]">
              Copy these now! For security, the full API key is hashed and cannot be viewed again.
            </p>
            <div>
              <label className="label">X-API-Key</label>
              <div className="flex gap-2">
                <input readOnly className="input font-mono text-xs" value={credentials.apiKey} />
                <button onClick={() => { navigator.clipboard.writeText(credentials.apiKey); toast('API key copied'); }} className="btn-secondary"><Copy className="h-4 w-4" /></button>
              </div>
            </div>
            <div>
              <label className="label">Webhook Secret (HMAC-SHA256)</label>
              <div className="flex gap-2">
                <input readOnly className="input font-mono text-xs" value={credentials.webhookSecret} />
                <button onClick={() => { navigator.clipboard.writeText(credentials.webhookSecret); toast('Webhook secret copied'); }} className="btn-secondary"><Copy className="h-4 w-4" /></button>
              </div>
            </div>
            <div className="flex justify-end">
              <button onClick={() => setCredentials(null)} className="btn-primary">Done</button>
            </div>
          </div>
        </div>
      )}

      {/* Test message modal */}
      {testSite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]">
          <form onSubmit={sendTest} className="w-full max-w-md rounded-2xl border border-[var(--pw-border)] bg-[var(--pw-surface)] p-6 shadow-2xl space-y-4">
            <h2 className="text-base font-extrabold text-[var(--pw-ink)]">Send Test Message — {testSite.name}</h2>
            {error && <div className="rounded-lg bg-[var(--pw-danger-soft)] p-2.5 text-xs text-[var(--pw-danger)]">{error}</div>}
            <div>
              <label className="label">Recipient WhatsApp Number</label>
              <input className="input" placeholder="+919876543210" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} required />
            </div>
            <div>
              <label className="label">Message (optional)</label>
              <textarea className="input" rows={3} placeholder="Leave blank for default test message" value={testMsg} onChange={(e) => setTestMsg(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTestSite(null)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary"><Send className="h-4 w-4" /> Send Test</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
