import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Search, ShoppingCart, X, XCircle } from 'lucide-react';
import { apiFetch } from '../api/client';
import { Badge } from '../components/Badge';
import { useToast } from '../components/ToastProvider';

const statusColors: Record<string, any> = {
  active: 'blue',
  abandoned: 'amber',
  recovering: 'violet',
  recovered: 'emerald',
  lost: 'slate',
  opted_out: 'rose',
};

const statusTabs = [
  { id: '', label: 'All' },
  { id: 'active', label: 'Active (Timer Running)' },
  { id: 'abandoned', label: 'Abandoned / Unpaid' },
  { id: 'recovering', label: 'Recovering (Msg Queued)' },
  { id: 'recovered', label: 'Recovered (Paid)' },
  { id: 'opted_out', label: 'Opted Out' },
];

export function CartsPage() {
  const { toast } = useToast();
  const [carts, setCarts] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [siteId, setSiteId] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<any>(null);

  const load = async () => {
    const qs = new URLSearchParams();
    if (siteId) qs.set('siteId', siteId);
    if (status) qs.set('status', status);
    if (search) qs.set('search', search);
    const [cRes, sRes] = await Promise.all([
      apiFetch(`/api/v1/carts?${qs}`),
      apiFetch('/api/v1/sites'),
    ]);
    setCarts(cRes.carts || []);
    setSites(sRes.sites || []);
  };

  useEffect(() => {
    load();
  }, [siteId, status]);

  const openDetail = async (id: string) => {
    const res = await apiFetch(`/api/v1/carts/${id}`);
    setSelected(res.cart);
  };

  const markRecovered = async (id: string) => {
    await apiFetch(`/api/v1/carts/${id}/mark-recovered`, { method: 'POST' });
    toast('Cart marked as recovered — pending reminders stopped');
    await openDetail(id);
    await load();
  };

  const cancelCart = async (id: string) => {
    await apiFetch(`/api/v1/carts/${id}/cancel`, { method: 'POST' });
    toast('Recovery sequence stopped', 'info');
    await openDetail(id);
    await load();
  };

  const exportCsv = () => {
    const header = ['Customer', 'Phone', 'Site', 'Total', 'Consent', 'Status', 'LastActivity'];
    const csv = [
      header.join(','),
      ...carts.map((c) =>
        [c.customerName || 'Guest', c.phone, c.site?.name || '', c.cartTotal, c.whatsappConsent, c.status, c.lastActivityAt]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(',')
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pulse-carts.csv';
    a.click();
    URL.revokeObjectURL(url);
    toast('Carts exported to CSV');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--pw-ink)]">Abandoned Carts</h1>
          <p className="mt-1 text-sm text-[var(--pw-muted)]">
            Track live checkouts, scheduled reminders, consent status, and recovery timelines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--pw-muted)]" />
            <input
              className="input h-9 w-52 pl-8 text-xs"
              placeholder="Search name / phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && load()}
            />
          </div>
          <select className="input h-9 w-44 py-1.5 text-xs" value={siteId} onChange={(e) => setSiteId(e.target.value)}>
            <option value="">All Sites</option>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button onClick={exportCsv} className="btn-secondary h-9">
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
        </div>
      </div>

      {/* Status filter pills */}
      <div className="flex flex-wrap gap-1.5">
        {statusTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setStatus(t.id)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              status === t.id
                ? 'border-[var(--pw-accent-border)] bg-[var(--pw-accent-soft)] text-[var(--pw-accent)]'
                : 'border-[var(--pw-border)] bg-[var(--pw-surface)] text-[var(--pw-muted)] hover:text-[var(--pw-ink)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--pw-surface-subtle)] text-[10.5px] font-bold uppercase tracking-wider text-[var(--pw-muted)]">
              <tr>
                <th className="px-6 py-3">Customer</th>
                <th className="px-4 py-3">Site</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Consent</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-6 py-3">Last Activity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--pw-border)]">
              {carts.map((cart) => (
                <tr key={cart.id} onClick={() => openDetail(cart.id)} className="cursor-pointer transition hover:bg-[var(--pw-surface-subtle)]">
                  <td className="px-6 py-3.5">
                    <div className="font-bold text-[var(--pw-ink)]">{cart.customerName || 'Guest'}</div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--pw-muted)] tabular-nums">
                      <span>{cart.phone}</span>
                      {cart.whatsappVerified === true && (
                        <span className="rounded bg-[var(--pw-success-soft)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--pw-success)]">
                          WA ✓
                        </span>
                      )}
                      {cart.whatsappVerified === false && (
                        <span className="rounded bg-[var(--pw-danger-soft)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--pw-danger)]">
                          Not on WA
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-[var(--pw-ink-secondary)]">{cart.site?.name}</td>
                  <td className="px-4 py-3.5 text-[var(--pw-muted)]">
                    {cart.items?.map((i: any) => `${i.name} ×${i.quantity}`).join(', ') || '—'}
                  </td>
                  <td className="px-4 py-3.5 text-right font-bold text-[var(--pw-ink)] tabular-nums">
                    ₹{Number(cart.cartTotal).toLocaleString('en-IN')}
                  </td>
                  <td className="px-4 py-3.5">
                    {cart.whatsappConsent ? <Badge dot variant="emerald">Opt-in</Badge> : <Badge variant="slate">No</Badge>}
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge dot variant={statusColors[cart.status] || 'slate'}>{cart.status}</Badge>
                  </td>
                  <td className="px-6 py-3.5 text-[11px] text-[var(--pw-muted)] tabular-nums">
                    {new Date(cart.lastActivityAt).toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
              {carts.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-14 text-center">
                    <ShoppingCart className="mx-auto mb-2 h-6 w-6 text-[var(--pw-muted)]" />
                    <div className="text-xs font-semibold text-[var(--pw-ink)]">No carts match your filters</div>
                    <div className="mt-1 text-[11px] text-[var(--pw-muted)]">
                      Send a cart event via the Push API or Pull sync to watch recoveries live.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Slide-over detail drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]" onClick={() => setSelected(null)}>
          <div className="flex h-full w-full max-w-xl flex-col bg-[var(--pw-surface)] border-l border-[var(--pw-border)] shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[var(--pw-border)] px-6 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-[var(--pw-ink)]">{selected.customerName || selected.phone}</h2>
                <p className="text-xs text-[var(--pw-muted)] tabular-nums">Cart ID: {selected.externalCartId} · {selected.phone}</p>
              </div>
              <button onClick={() => setSelected(null)} className="rounded-lg p-1.5 text-[var(--pw-muted)] hover:bg-[var(--pw-surface-subtle)]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] p-4">
                <div className="flex items-center gap-3">
                  <Badge dot variant={statusColors[selected.status] || 'slate'}>{selected.status}</Badge>
                  <span className="text-xl font-extrabold text-[var(--pw-ink)] tabular-nums">
                    ₹{Number(selected.cartTotal).toLocaleString('en-IN')}
                  </span>
                </div>
                {['active', 'abandoned', 'recovering'].includes(selected.status) && (
                  <div className="flex gap-2">
                    <button onClick={() => markRecovered(selected.id)} className="btn-primary">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Mark Recovered
                    </button>
                    <button onClick={() => cancelCart(selected.id)} className="btn-secondary">
                      <XCircle className="h-3.5 w-3.5" /> Stop
                    </button>
                  </div>
                )}
              </div>

              <div>
                <h3 className="label">Cart Items</h3>
                <div className="divide-y divide-[var(--pw-border)] rounded-xl border border-[var(--pw-border)]">
                  {selected.items?.map((it: any) => (
                    <div key={it.id} className="flex items-center justify-between px-4 py-3 text-xs">
                      <span className="font-semibold text-[var(--pw-ink)]">{it.name} × {it.quantity}</span>
                      <span className="font-bold text-[var(--pw-ink)] tabular-nums">₹{Number(it.price).toLocaleString('en-IN')}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="label">Scheduled Sequence Timeline</h3>
                <div className="space-y-2.5">
                  {(selected.scheduledMessages || []).map((sm: any) => (
                    <div key={sm.id} className="rounded-xl border border-[var(--pw-border)] p-4 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[var(--pw-ink)]">Step {sm.step?.stepOrder}: {sm.step?.name}</span>
                        <Badge dot variant={sm.status === 'sent' || sm.status === 'sandbox' ? 'emerald' : sm.status === 'cancelled' ? 'slate' : sm.status === 'failed' ? 'rose' : 'amber'}>
                          {sm.status}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-[var(--pw-muted)] tabular-nums">
                        Scheduled: {new Date(sm.scheduledFor).toLocaleString('en-IN')}
                      </div>
                      {sm.renderedBody && (
                        <div className="rounded-lg bg-[var(--pw-surface-subtle)] p-2.5 text-[var(--pw-ink-secondary)]">
                          {sm.renderedBody}
                        </div>
                      )}
                      {sm.lastError && <div className="text-[var(--pw-danger)]">{sm.lastError}</div>}
                    </div>
                  ))}
                  {(!selected.scheduledMessages || selected.scheduledMessages.length === 0) && (
                    <div className="rounded-xl border border-dashed border-[var(--pw-border)] p-6 text-center text-xs text-[var(--pw-muted)]">
                      No sequence messages scheduled yet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
