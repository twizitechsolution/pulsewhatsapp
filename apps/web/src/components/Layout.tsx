import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  Code2,
  Globe,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Settings,
  ShoppingCart,
  Smartphone,
  Sun,
  Workflow,
  X,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from './BrandLogo';
import { CommandPalette } from './CommandPalette';

const routeTitles: Record<string, { group: string; title: string }> = {
  '/': { group: 'Workspace', title: 'Overview & Analytics' },
  '/inbox': { group: 'Workspace', title: 'Shared Inbox' },
  '/carts': { group: 'Workspace', title: 'Abandoned Carts' },
  '/sites': { group: 'Workspace', title: 'Connected Sites' },
  '/accounts': { group: 'Automation', title: 'WhatsApp Accounts' },
  '/sequences': { group: 'Automation', title: 'Recovery Sequences' },
  '/knowledge': { group: 'Automation', title: 'Brand & Knowledge' },
  '/integration': { group: 'Developers', title: 'Integration Guide' },
  '/settings': { group: 'System', title: 'Settings & AI Logs' },
};

export function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const [stats, setStats] = useState({
    unreadAlerts: 0,
    openHandoffs: 0,
    sitesCount: 0,
    accountsConnected: 0,
    accountsTotal: 0,
    sentToday: 0,
    dailyCap: 200,
    apiOk: true,
    alerts: [] as any[],
  });

  const loadPulse = async () => {
    try {
      const [sitesRes, accRes, alertsRes] = await Promise.all([
        apiFetch('/api/v1/sites').catch(() => ({ sites: [] })),
        apiFetch('/api/v1/accounts').catch(() => ({ accounts: [] })),
        apiFetch('/api/v1/events/alerts').catch(() => ({ alerts: [] })),
      ]);
      const accounts = accRes.accounts || [];
      const alerts = (alertsRes.alerts || []).filter((a: any) => !a.isRead);
      const sentToday = accounts.reduce((s: number, a: any) => s + (a.sentToday || 0), 0);
      const dailyCap = accounts.reduce((s: number, a: any) => s + (a.dailyCap || 0), 0) || 200;
      const connected = accounts.filter((a: any) => a.status === 'active').length;
      setStats({
        unreadAlerts: alerts.length,
        openHandoffs: alerts.filter((a: any) => a.type === 'handoff_requested').length,
        sitesCount: (sitesRes.sites || []).length,
        accountsConnected: connected,
        accountsTotal: accounts.length,
        sentToday,
        dailyCap,
        apiOk: true,
        alerts: alerts.slice(0, 6),
      });
    } catch {
      setStats((prev) => ({ ...prev, apiOk: false }));
    }
  };

  useEffect(() => {
    const saved = localStorage.getItem('pw_theme') === 'dark';
    setDark(saved);
    document.documentElement.classList.toggle('dark', saved);
    loadPulse();
    const t = setInterval(loadPulse, 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setCmdOpen(false);
        setBellOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    localStorage.setItem('pw_theme', next ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', next);
  };

  const markRead = async (id: string) => {
    await apiFetch(`/api/v1/events/alerts/${id}/read`, { method: 'POST' }).catch(() => {});
    loadPulse();
  };

  const navGroups = [
    {
      label: 'Workspace',
      items: [
        { to: '/', label: 'Overview', icon: BarChart3, end: true },
        {
          to: '/inbox',
          label: 'Shared inbox',
          icon: MessageSquare,
          badge: stats.openHandoffs > 0 ? String(stats.openHandoffs) : undefined,
          badgeTone: 'danger',
        },
        { to: '/carts', label: 'Abandoned carts', icon: ShoppingCart },
        {
          to: '/sites',
          label: 'Sites',
          icon: Globe,
          badge: stats.sitesCount > 0 ? String(stats.sitesCount) : undefined,
        },
      ],
    },
    {
      label: 'Automation',
      items: [
        {
          to: '/accounts',
          label: 'WhatsApp accounts',
          icon: Smartphone,
          badge: `${stats.accountsConnected}/${stats.accountsTotal}`,
        },
        { to: '/sequences', label: 'Sequences', icon: Workflow },
        { to: '/knowledge', label: 'Brand & knowledge', icon: BookOpen },
      ],
    },
    {
      label: 'Developers & System',
      items: [
        { to: '/integration', label: 'Integration guide', icon: Code2 },
        { to: '/settings', label: 'Settings & AI logs', icon: Settings },
      ],
    },
  ];

  const meta = routeTitles[location.pathname] || { group: 'Workspace', title: 'Pulse WhatsApp' };
  const capPct = Math.min(100, Math.round((stats.sentToday / Math.max(1, stats.dailyCap)) * 100));

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[var(--pw-surface)] px-3 py-4">
      <div>
        <div className="mb-6 flex items-center justify-between px-1.5">
          <Link to="/" onClick={() => setSidebarOpen(false)}>
            <BrandLogo />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-[var(--pw-muted)] hover:bg-[var(--pw-surface-subtle)] lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-5">
          {navGroups.map((group) => (
            <div key={group.label}>
              <div className="mb-1.5 px-2.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[var(--pw-muted)]">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center justify-between rounded-[9px] border px-2.5 py-2 text-[13.5px] transition ${
                          isActive
                            ? 'border-[var(--pw-accent-border)] bg-[var(--pw-accent-soft)] font-bold text-[var(--pw-ink)]'
                            : 'border-transparent font-medium text-[var(--pw-ink-secondary)] hover:bg-[var(--pw-surface-subtle)] hover:text-[var(--pw-ink)]'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span className="flex items-center gap-2.5">
                            <Icon
                              className={`h-[17px] w-[17px] shrink-0 ${
                                isActive ? 'text-[var(--pw-accent)]' : 'text-[var(--pw-muted)]'
                              }`}
                            />
                            <span>{item.label}</span>
                          </span>
                          {item.badge !== undefined && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                                item.badgeTone === 'danger'
                                  ? 'bg-[var(--pw-danger-soft)] text-[var(--pw-danger)]'
                                  : 'bg-[var(--pw-surface-subtle)] text-[var(--pw-muted)]'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom capacity & system status card (inspired by Page Banao) */}
      <div className="mt-6 space-y-2.5 border-t border-[var(--pw-border)] pt-4">
        <div className="rounded-xl border border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] p-3">
          <div className="flex items-center justify-between text-xs font-bold text-[var(--pw-ink)]">
            <span className="flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  stats.apiOk ? 'bg-[var(--pw-success)] animate-pulse' : 'bg-[var(--pw-danger)]'
                }`}
              />
              System Healthy
            </span>
            <Link to="/accounts" className="text-[11px] font-semibold text-[var(--pw-accent)] hover:underline">
              Manage
            </Link>
          </div>

          <div className="mt-2.5 space-y-2 text-[11px] text-[var(--pw-muted)]">
            <div>
              <div className="mb-1 flex justify-between tabular-nums">
                <span>Daily send cap</span>
                <span className="font-semibold text-[var(--pw-ink)]">
                  {stats.sentToday} / {stats.dailyCap}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--pw-border)]">
                <div
                  className="h-full rounded-full bg-[var(--pw-accent)] transition-all"
                  style={{ width: `${capPct}%` }}
                />
              </div>
            </div>
            <div className="flex justify-between tabular-nums">
              <span>WhatsApp connected</span>
              <span className="font-semibold text-[var(--pw-ink)]">
                {stats.accountsConnected} of {stats.accountsTotal}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-between rounded-[9px] px-2.5 py-2 text-xs font-medium text-[var(--pw-muted)] transition hover:bg-[var(--pw-surface-subtle)] hover:text-[var(--pw-danger)]"
        >
          <span className="flex min-w-0 items-center gap-2">
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{user?.email}</span>
          </span>
          <span className="ml-2 rounded bg-[var(--pw-surface-subtle)] px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[var(--pw-accent)]">
            {user?.role}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--pw-bg)] text-[var(--pw-ink)]">
      {/* Desktop sticky sidebar */}
      <aside className="hidden w-[248px] shrink-0 border-r border-[var(--pw-border)] lg:block">
        <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
      </aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[264px] border-r border-[var(--pw-border)] bg-[var(--pw-surface)] shadow-xl">
            {sidebarContent}
          </div>
          <div className="flex-1 bg-black/50 backdrop-blur-[1px]" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[60px] items-center justify-between border-b border-[var(--pw-border)] bg-[var(--pw-surface)]/90 px-4 backdrop-blur-md sm:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-[var(--pw-border)] p-1.5 text-[var(--pw-muted)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-[13px] text-[var(--pw-muted)]">
              <span className="hidden sm:inline">{meta.group}</span>
              <span className="mx-1.5 hidden sm:inline">/</span>
              <span className="font-bold text-[var(--pw-ink)]">{meta.title}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Command palette trigger */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden h-9 items-center gap-2 rounded-[9px] border border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] px-3 text-xs text-[var(--pw-muted)] transition hover:border-[var(--pw-border-strong)] hover:text-[var(--pw-ink)] md:flex"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Quick jump...</span>
              <kbd className="ml-2 rounded border border-[var(--pw-border)] bg-[var(--pw-surface)] px-1.5 py-0.5 text-[10px] font-semibold">
                Ctrl K
              </kbd>
            </button>

            {/* Alerts bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((v) => !v)}
                aria-label="Alerts"
                className="relative flex h-9 w-9 items-center justify-center rounded-[9px] border border-[var(--pw-border)] bg-[var(--pw-surface)] text-[var(--pw-muted)] transition hover:bg-[var(--pw-surface-subtle)] hover:text-[var(--pw-ink)]"
              >
                <Bell className="h-4 w-4" />
                {stats.unreadAlerts > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--pw-danger)] px-1 text-[9px] font-bold text-white">
                    {stats.unreadAlerts}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-[var(--pw-border)] bg-[var(--pw-surface)] shadow-xl z-40">
                  <div className="flex items-center justify-between border-b border-[var(--pw-border)] px-4 py-2.5">
                    <span className="text-xs font-bold text-[var(--pw-ink)]">Notifications</span>
                    <button onClick={() => setBellOpen(false)} className="text-[var(--pw-muted)] hover:text-[var(--pw-ink)]">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[var(--pw-border)]">
                    {stats.alerts.map((a) => (
                      <div key={a.id} className="p-3 text-xs hover:bg-[var(--pw-surface-subtle)]">
                        <div className="font-semibold text-[var(--pw-ink)]">{a.title}</div>
                        <div className="mt-0.5 text-[var(--pw-muted)]">{a.message}</div>
                        <button
                          onClick={() => markRead(a.id)}
                          className="mt-1.5 text-[11px] font-semibold text-[var(--pw-accent)] hover:underline"
                        >
                          Mark as read
                        </button>
                      </div>
                    ))}
                    {stats.alerts.length === 0 && (
                      <div className="p-6 text-center text-xs text-[var(--pw-muted)]">All caught up! No unread alerts.</div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex h-9 w-9 items-center justify-center rounded-[9px] border border-[var(--pw-border)] bg-[var(--pw-surface)] text-[var(--pw-muted)] transition hover:bg-[var(--pw-surface-subtle)] hover:text-[var(--pw-ink)]"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Primary CTA */}
            <button
              type="button"
              onClick={() => navigate('/sites')}
              className="btn-primary h-9"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Add site</span>
            </button>
          </div>
        </header>

        <main
          className={
            location.pathname === '/inbox'
              ? 'flex-1 overflow-hidden p-3 sm:p-4'
              : 'mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-7'
          }
        >
          <Outlet />
        </main>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
