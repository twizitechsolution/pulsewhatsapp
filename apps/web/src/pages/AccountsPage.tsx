import { useEffect, useState } from 'react';
import { Pause, Play, Plus, QrCode, RefreshCw, ShieldCheck, Smartphone, Trash2, X } from 'lucide-react';
import { apiFetch } from '../api/client';
import { Badge } from '../components/Badge';
import { useToast } from '../components/ToastProvider';

const emptyAccount = {
  name: '',
  provider: 'evolution',
  evolutionInstanceName: '',
  evolutionApiUrl: '',
  evolutionApiKey: '',
  metaPhoneNumberId: '',
  metaWabaId: '',
  metaAccessToken: '',
  metaWebhookVerifyToken: '',
  dailyCap: 200,
  minDelaySeconds: 8,
  maxDelaySeconds: 25,
  errorPauseThreshold: 5,
};

export function AccountsPage() {
  const { toast } = useToast();
  const [accounts, setAccounts] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>(emptyAccount);
  const [qrModal, setQrModal] = useState<{ account: any; base64?: string | null; code?: string | null; connected?: boolean; loading: boolean; error?: string } | null>(null);
  const [error, setError] = useState('');

  const load = async () => {
    const res = await apiFetch('/api/v1/accounts');
    setAccounts(res.accounts || []);
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyAccount);
    setError('');
    setShowModal(true);
  };

  const openEdit = (acc: any) => {
    setEditing(acc);
    setForm({
      name: acc.name,
      provider: acc.provider,
      evolutionInstanceName: acc.evolutionInstanceName || '',
      evolutionApiUrl: acc.evolutionApiUrl || '',
      evolutionApiKey: '',
      metaPhoneNumberId: acc.metaPhoneNumberId || '',
      metaWabaId: acc.metaWabaId || '',
      metaAccessToken: '',
      metaWebhookVerifyToken: acc.metaWebhookVerifyToken || '',
      dailyCap: acc.dailyCap,
      minDelaySeconds: acc.minDelaySeconds,
      maxDelaySeconds: acc.maxDelaySeconds,
      errorPauseThreshold: acc.errorPauseThreshold,
    });
    setError('');
    setShowModal(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const payload: any = {
      name: form.name,
      provider: form.provider,
      dailyCap: Number(form.dailyCap),
      minDelaySeconds: Number(form.minDelaySeconds),
      maxDelaySeconds: Number(form.maxDelaySeconds),
      errorPauseThreshold: Number(form.errorPauseThreshold),
    };
    if (form.provider === 'evolution') {
      if (form.evolutionInstanceName) payload.evolutionInstanceName = form.evolutionInstanceName;
      if (form.evolutionApiUrl) payload.evolutionApiUrl = form.evolutionApiUrl;
      if (form.evolutionApiKey) payload.evolutionApiKey = form.evolutionApiKey;
    } else {
      if (form.metaPhoneNumberId) payload.metaPhoneNumberId = form.metaPhoneNumberId;
      if (form.metaWabaId) payload.metaWabaId = form.metaWabaId;
      if (form.metaAccessToken) payload.metaAccessToken = form.metaAccessToken;
      if (form.metaWebhookVerifyToken) payload.metaWebhookVerifyToken = form.metaWebhookVerifyToken;
    }
    try {
      if (editing) {
        await apiFetch(`/api/v1/accounts/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        toast('Account updated');
      } else {
        await apiFetch('/api/v1/accounts', { method: 'POST', body: JSON.stringify(payload) });
        toast('WhatsApp account added');
      }
      setShowModal(false);
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const openQr = async (acc: any) => {
    setQrModal({ account: acc, loading: true });
    try {
      await apiFetch(`/api/v1/accounts/${acc.id}/evolution/init`, { method: 'POST' });
      const qr = await apiFetch(`/api/v1/accounts/${acc.id}/qr`);
      setQrModal({ account: acc, base64: qr.base64, code: qr.code, connected: qr.connected, loading: false });
      await load();
    } catch (err: any) {
      setQrModal({ account: acc, loading: false, error: err.message });
    }
  };

  const refreshStatus = async (acc: any) => {
    const res = await apiFetch(`/api/v1/accounts/${acc.id}/status`);
    if (res.connected) {
      toast(`${acc.name}: Connected${res.phoneNumber ? ` (${res.phoneNumber})` : ''}`, 'success');
    } else {
      toast(`${acc.name}: ${res.error || res.state}`, 'error');
    }
    await load();
  };

  const togglePause = async (acc: any) => {
    const next = acc.status === 'paused' ? 'active' : 'paused';
    await apiFetch(`/api/v1/accounts/${acc.id}`, { method: 'PATCH', body: JSON.stringify({ status: next }) });
    toast(`${acc.name} ${next === 'paused' ? 'paused' : 'resumed'}`, 'info');
    await load();
  };

  const remove = async (acc: any) => {
    if (!confirm(`Delete WhatsApp account "${acc.name}"?`)) return;
    await apiFetch(`/api/v1/accounts/${acc.id}`, { method: 'DELETE' });
    toast('Account deleted', 'info');
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--pw-ink)]">WhatsApp Accounts</h1>
          <p className="mt-1 text-sm text-[var(--pw-muted)]">
            Manage Evolution API (QR) and official Meta Cloud API accounts with anti-ban safety controls.
          </p>
        </div>
        <button onClick={openCreate} className="btn-primary h-9">
          <Plus className="h-4 w-4" /> Add Account
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {accounts.map((acc) => {
          const capPct = Math.min(100, Math.round(((acc.sentToday || 0) / Math.max(1, acc.dailyCap)) * 100));
          return (
            <div key={acc.id} className="card p-5 space-y-4 hover:border-[var(--pw-border-strong)]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    acc.provider === 'cloud_api'
                      ? 'bg-[var(--pw-info-soft)] text-[var(--pw-info)]'
                      : 'bg-[var(--pw-accent-soft)] text-[var(--pw-accent)]'
                  }`}>
                    {acc.provider === 'cloud_api' ? <ShieldCheck className="h-5 w-5" /> : <Smartphone className="h-5 w-5" />}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[var(--pw-ink)]">{acc.name}</h3>
                    <div className="text-xs text-[var(--pw-muted)] tabular-nums">{acc.phoneNumber || 'Not connected'}</div>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <Badge variant={acc.provider === 'cloud_api' ? 'blue' : 'slate'}>
                    {acc.provider === 'cloud_api' ? 'Cloud API' : 'Evolution'}
                  </Badge>
                  <Badge dot variant={acc.status === 'active' ? 'emerald' : acc.status === 'paused' ? 'amber' : 'rose'}>
                    {acc.status}
                  </Badge>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] p-3.5 space-y-3 text-xs">
                <div>
                  <div className="mb-1 flex justify-between tabular-nums">
                    <span className="font-semibold text-[var(--pw-muted)]">Daily sending cap</span>
                    <span className="font-bold text-[var(--pw-ink)]">{acc.sentToday} / {acc.dailyCap}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--pw-border)]">
                    <div className="h-full rounded-full bg-[var(--pw-accent)] transition-all" style={{ width: `${capPct}%` }} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--pw-muted)]">Random Delay</span>
                    <div className="font-bold text-[var(--pw-ink)] tabular-nums">{acc.minDelaySeconds}s – {acc.maxDelaySeconds}s</div>
                  </div>
                  <div>
                    <span className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--pw-muted)]">Error Circuit Breaker</span>
                    <div className="font-bold text-[var(--pw-ink)] tabular-nums">{acc.consecutiveErrors} / {acc.errorPauseThreshold}</div>
                  </div>
                </div>
              </div>

              {acc.lastError && (
                <div className="rounded-lg bg-[var(--pw-danger-soft)] px-3 py-2 text-xs text-[var(--pw-danger)]">
                  Last error: {acc.lastError}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {acc.provider === 'evolution' && (
                  <button onClick={() => openQr(acc)} className="btn-primary">
                    <QrCode className="h-3.5 w-3.5" /> Scan QR
                  </button>
                )}
                <button onClick={() => refreshStatus(acc)} className="btn-secondary">
                  <RefreshCw className="h-3.5 w-3.5" /> Status
                </button>
                <button onClick={() => openEdit(acc)} className="btn-secondary">Edit</button>
                <button onClick={() => togglePause(acc)} className="btn-secondary">
                  {acc.status === 'paused' ? <><Play className="h-3.5 w-3.5" /> Resume</> : <><Pause className="h-3.5 w-3.5" /> Pause</>}
                </button>
                <button
                  onClick={() => remove(acc)}
                  className="ml-auto rounded-lg p-2 text-[var(--pw-muted)] transition hover:bg-[var(--pw-danger-soft)] hover:text-[var(--pw-danger)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add/Edit modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]">
          <form onSubmit={save} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--pw-border)] bg-[var(--pw-surface)] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[var(--pw-ink)]">{editing ? 'Edit Account' : 'Add WhatsApp Account'}</h2>
              <button type="button" onClick={() => setShowModal(false)} className="text-[var(--pw-muted)]"><X className="h-5 w-5" /></button>
            </div>
            {error && <div className="rounded-lg bg-[var(--pw-danger-soft)] p-3 text-xs text-[var(--pw-danger)]">{error}</div>}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Account Name</label>
                <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div>
                <label className="label">Provider</label>
                <select className="input" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })}>
                  <option value="evolution">Evolution API (QR Code)</option>
                  <option value="cloud_api">Meta WhatsApp Cloud API</option>
                </select>
              </div>
            </div>

            {form.provider === 'evolution' ? (
              <div className="space-y-3 rounded-xl border border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] p-4">
                <div>
                  <label className="label">Instance Name</label>
                  <input className="input" placeholder="pulse-main" value={form.evolutionInstanceName} onChange={(e) => setForm({ ...form, evolutionInstanceName: e.target.value })} />
                </div>
                <div>
                  <label className="label">Evolution API URL (optional)</label>
                  <input className="input" placeholder="http://evolution-api:8080" value={form.evolutionApiUrl} onChange={(e) => setForm({ ...form, evolutionApiUrl: e.target.value })} />
                </div>
                <div>
                  <label className="label">Evolution API Key (optional)</label>
                  <input type="password" className="input" placeholder="Leave blank for env default" value={form.evolutionApiKey} onChange={(e) => setForm({ ...form, evolutionApiKey: e.target.value })} />
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-[var(--pw-border)] bg-[var(--pw-info-soft)] p-4">
                <div>
                  <label className="label">Meta Phone Number ID</label>
                  <input className="input" value={form.metaPhoneNumberId} onChange={(e) => setForm({ ...form, metaPhoneNumberId: e.target.value })} />
                </div>
                <div>
                  <label className="label">WABA ID</label>
                  <input className="input" value={form.metaWabaId} onChange={(e) => setForm({ ...form, metaWabaId: e.target.value })} />
                </div>
                <div>
                  <label className="label">Permanent Access Token</label>
                  <input type="password" className="input" placeholder={editing ? 'Leave blank to keep existing' : ''} value={form.metaAccessToken} onChange={(e) => setForm({ ...form, metaAccessToken: e.target.value })} />
                </div>
                <div>
                  <label className="label">Webhook Verify Token</label>
                  <input className="input" value={form.metaWebhookVerifyToken} onChange={(e) => setForm({ ...form, metaWebhookVerifyToken: e.target.value })} />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div><label className="label">Daily Cap</label><input type="number" className="input" min={1} value={form.dailyCap} onChange={(e) => setForm({ ...form, dailyCap: e.target.value })} /></div>
              <div><label className="label">Min Delay</label><input type="number" className="input" min={1} value={form.minDelaySeconds} onChange={(e) => setForm({ ...form, minDelaySeconds: e.target.value })} /></div>
              <div><label className="label">Max Delay</label><input type="number" className="input" min={1} value={form.maxDelaySeconds} onChange={(e) => setForm({ ...form, maxDelaySeconds: e.target.value })} /></div>
              <div><label className="label">Error Pause</label><input type="number" className="input" min={1} value={form.errorPauseThreshold} onChange={(e) => setForm({ ...form, errorPauseThreshold: e.target.value })} /></div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowModal(false)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary">{editing ? 'Save Changes' : 'Create Account'}</button>
            </div>
          </form>
        </div>
      )}

      {/* QR Code Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--pw-border)] bg-[var(--pw-surface)] p-6 text-center shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[var(--pw-ink)]">Link WhatsApp — {qrModal.account.name}</h2>
              <button onClick={() => setQrModal(null)} className="text-[var(--pw-muted)]"><X className="h-5 w-5" /></button>
            </div>
            {qrModal.loading ? (
              <div className="py-14 flex flex-col items-center gap-3 text-xs text-[var(--pw-muted)]">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--pw-border)] border-t-[var(--pw-accent)]" />
                Initializing Evolution instance &amp; generating QR...
              </div>
            ) : qrModal.error ? (
              <div className="rounded-xl bg-[var(--pw-danger-soft)] p-4 text-xs text-[var(--pw-danger)]">{qrModal.error}</div>
            ) : qrModal.connected ? (
              <div className="rounded-xl bg-[var(--pw-success-soft)] p-6 text-sm font-bold text-[var(--pw-success)]">
                Connected and ready to send!
              </div>
            ) : qrModal.base64 ? (
              <div className="flex flex-col items-center gap-3">
                <div className="rounded-2xl border border-[var(--pw-border)] bg-white p-3 shadow-sm">
                  <img
                    src={qrModal.base64.startsWith('data:') ? qrModal.base64 : `data:image/png;base64,${qrModal.base64}`}
                    alt="WhatsApp QR Code"
                    className="h-60 w-60 rounded-lg"
                  />
                </div>
                <p className="text-xs text-[var(--pw-muted)] leading-relaxed">
                  Open WhatsApp on your test phone → <strong>Linked Devices</strong> → <strong>Link a Device</strong> and scan this code.
                </p>
                <button onClick={() => openQr(qrModal.account)} className="btn-secondary">
                  <RefreshCw className="h-3.5 w-3.5" /> Refresh QR Code
                </button>
              </div>
            ) : (
              <div className="py-8 text-xs text-[var(--pw-muted)]">No QR code returned yet. Click refresh in a few seconds.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
