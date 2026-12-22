import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  IndianRupee,
  MessageSquare,
  Send,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiFetch } from '../api/client';
import { Badge } from '../components/Badge';
import { useToast } from '../components/ToastProvider';

export function AnalyticsPage() {
  const { toast } = useToast();
  const [data, setData] = useState<any>(null);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [sites, setSites] = useState<any[]>([]);
  const [siteId, setSiteId] = useState('');
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const from = new Date(Date.now() - days * 86400000).toISOString();
      const qs = new URLSearchParams({ from, ...(siteId ? { siteId } : {}) });
      const [analyticsRes, alertsRes, sitesRes] = await Promise.all([
        apiFetch(`/api/v1/analytics?${qs}`),
        apiFetch('/api/v1/events/alerts'),
        apiFetch('/api/v1/sites'),
      ]);
      setData(analyticsRes);
      setAlerts((alertsRes.alerts || []).filter((a: any) => !a.isRead).slice(0, 4));
      setSites(sitesRes.sites || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [siteId, days]);

  const dismissAlert = async (id: string) => {
    await apiFetch(`/api/v1/events/alerts/${id}/read`, { method: 'POST' });
    setAlerts((prev) => prev.filter((a) => a.id !== id));
    toast('Alert dismissed', 'info');
  };

  const exportCsv = () => {
    const rows = data?.bySite || [];
    const header = ['Site', 'Domain', 'Status', 'Abandoned', 'Sent', 'Replies', 'Recovered', 'Rate%', 'Revenue', 'Cost'];
    const csv = [
      header.join(','),
      ...rows.map((r: any) =>
        [r.siteName, r.domain, r.status, r.cartsAbandoned, r.messagesSent, r.repliesReceived, r.cartsRecovered, r.recoveryRate, r.recoveredRevenue, r.messageCost]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(',')
      ),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulse-analytics-${days}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Analytics CSV exported');
  };

  const s = data?.summary || {};
  const kpis = [
    { label: 'Recovered Revenue', value: `₹${Number(s.recoveredRevenue || 0).toLocaleString('en-IN')}`, icon: IndianRupee, tone: 'bg-[var(--pw-success-soft)] text-[var(--pw-success)]' },
    { label: 'Recovery Rate', value: `${s.recoveryRate ?? 0}%`, icon: TrendingUp, tone: 'bg-[var(--pw-accent-soft)] text-[var(--pw-accent)]' },
    { label: 'Carts Recovered', value: s.cartsRecovered ?? 0, icon: CheckCircle2, tone: 'bg-[var(--pw-success-soft)] text-[var(--pw-success)]' },
    { label: 'Carts Abandoned', value: s.cartsAbandoned ?? 0, icon: ShoppingCart, tone: 'bg-[var(--pw-warning-soft)] text-[var(--pw-warning)]' },
    { label: 'Messages Sent', value: s.messagesSent ?? 0, icon: Send, tone: 'bg-[var(--pw-info-soft)] text-[var(--pw-info)]' },
    { label: 'Replies Received', value: s.repliesReceived ?? 0, icon: MessageSquare, tone: 'bg-[var(--pw-violet-soft)] text-[var(--pw-violet)]' },
    { label: 'Est. Message Cost', value: `₹${Number(s.messageCost || 0).toFixed(2)}`, icon: IndianRupee, tone: 'bg-[var(--pw-surface-subtle)] text-[var(--pw-muted)]' },
    { label: 'Open Handoffs', value: s.openHandoffs ?? 0, icon: AlertTriangle, tone: 'bg-[var(--pw-danger-soft)] text-[var(--pw-danger)]' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--pw-ink)]">Analytics Overview</h1>
          <p className="mt-1 text-sm text-[var(--pw-muted)]">
            Real-time abandoned cart recovery, customer engagement, and revenue attribution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[9px] border border-[var(--pw-border)] bg-[var(--pw-surface)] p-0.5">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`rounded-[7px] px-3 py-1.5 text-xs font-semibold transition ${
                  days === d
                    ? 'bg-[var(--pw-accent)] text-white shadow-sm'
                    : 'text-[var(--pw-muted)] hover:text-[var(--pw-ink)]'
                }`}
              >
                {d}D
              </button>
            ))}
          </div>

          <select className="input h-9 w-48 py-1.5 text-xs" value={siteId} onChange={(e) => setSiteId(e.target.value)}>
            <option value="">All Connected Sites</option>
            {sites.map((site) => (
              <option key={site.id} value={site.id}>{site.name}</option>
            ))}
          </select>

          <button onClick={exportCsv} className="btn-secondary h-9">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="space-y-2">
          {alerts.map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/60 bg-[var(--pw-warning-soft)] px-4 py-3 text-xs"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--pw-warning)]" />
                <div>
                  <span className="font-bold text-[var(--pw-ink)]">{a.title}</span>
                  <span className="ml-2 text-[var(--pw-ink-secondary)]">{a.message}</span>
                </div>
              </div>
              <button
                onClick={() => dismissAlert(a.id)}
                className="font-semibold text-[var(--pw-warning)] hover:underline"
              >
                Dismiss
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="card p-5 hover:border-[var(--pw-border-strong)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--pw-muted)]">
                {label}
              </span>
              <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tone}`}>
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-3 text-[26px] font-extrabold leading-none tracking-tight text-[var(--pw-ink)] tabular-nums">
              {loading ? '—' : value}
            </div>
          </div>
        ))}
      </div>

      <div className="card p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--pw-ink)]">Daily Recovery &amp; Messaging Activity</h2>
            <p className="text-xs text-[var(--pw-muted)]">Abandoned vs recovered carts alongside outbound reminders and customer replies.</p>
          </div>
        </div>
        <div className="h-72 w-full">
          {data?.timeseries?.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.timeseries} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--pw-border)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--pw-muted)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--pw-muted)' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--pw-surface)',
                    borderColor: 'var(--pw-border)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: 'var(--pw-ink)',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="abandoned" name="Abandoned" fill="#f59e0b" radius={[5, 5, 0, 0]} />
                <Bar dataKey="recovered" name="Recovered" fill="#10b981" radius={[5, 5, 0, 0]} />
                <Bar dataKey="sent" name="Sent" fill="#3b82f6" radius={[5, 5, 0, 0]} />
                <Bar dataKey="replies" name="Replies" fill="#8b5cf6" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-[var(--pw-border)] text-sm text-[var(--pw-muted)]">
              No cart or message activity in the selected window yet.
            </div>
          )}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--pw-border)] px-6 py-4">
          <h2 className="text-base font-bold text-[var(--pw-ink)]">Performance by Site</h2>
          <span className="text-xs font-medium text-[var(--pw-muted)] tabular-nums">
            {(data?.bySite || []).length} connected site(s)
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--pw-surface-subtle)] text-[10.5px] font-bold uppercase tracking-wider text-[var(--pw-muted)]">
              <tr>
                <th className="px-6 py-3">Site</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Abandoned</th>
                <th className="px-4 py-3 text-right">Sent</th>
                <th className="px-4 py-3 text-right">Replies</th>
                <th className="px-4 py-3 text-right">Recovered</th>
                <th className="px-4 py-3 text-right">Rate</th>
                <th className="px-4 py-3 text-right">Revenue</th>
                <th className="px-6 py-3 text-right">Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--pw-border)]">
              {(data?.bySite || []).map((row: any) => (
                <tr key={row.siteId} className="transition hover:bg-[var(--pw-surface-subtle)]">
                  <td className="px-6 py-3.5">
                    <div className="font-bold text-[var(--pw-ink)]">{row.siteName}</div>
                    <div className="text-[11px] text-[var(--pw-muted)]">{row.domain}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge dot variant={row.status === 'active' ? 'emerald' : 'amber'}>{row.status}</Badge>
                  </td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-[var(--pw-ink-secondary)]">{row.cartsAbandoned}</td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-[var(--pw-ink-secondary)]">{row.messagesSent}</td>
                  <td className="px-4 py-3.5 text-right tabular-nums text-[var(--pw-ink-secondary)]">{row.repliesReceived}</td>
                  <td className="px-4 py-3.5 text-right tabular-nums font-bold text-[var(--pw-success)]">{row.cartsRecovered}</td>
                  <td className="px-4 py-3.5 text-right tabular-nums font-semibold">{row.recoveryRate}%</td>
                  <td className="px-4 py-3.5 text-right tabular-nums font-bold text-[var(--pw-ink)]">₹{row.recoveredRevenue.toLocaleString('en-IN')}</td>
                  <td className="px-6 py-3.5 text-right tabular-nums text-[var(--pw-muted)]">₹{row.messageCost.toFixed(2)}</td>
                </tr>
              ))}
              {(!data?.bySite || data.bySite.length === 0) && (
                <tr>
                  <td colSpan={9} className="px-6 py-10 text-center text-[var(--pw-muted)]">
                    No sites configured yet. Click “+ Add site” to connect your first store.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
