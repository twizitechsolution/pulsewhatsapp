import { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { Badge } from '../components/Badge';
import { useToast } from '../components/ToastProvider';

function OpenAILogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
      <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" />
    </svg>
  );
}

function AnthropicLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden="true">
      <path d="M13.827 3.52h3.603L24 20.48h-3.603l-6.57-16.96zm-7.258 0h3.767L16.906 20.48h-3.674l-1.343-3.461H5.017l-1.344 3.46H0L6.57 3.522zm4.132 10.228L8.453 7.687 6.205 13.748H10.7z" />
    </svg>
  );
}

function GeminiLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="url(#geminiGrad)" aria-hidden="true">
      <defs>
        <linearGradient id="geminiGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#4285F4" />
          <stop offset="50%" stopColor="#9B72CB" />
          <stop offset="100%" stopColor="#D96570" />
        </linearGradient>
      </defs>
      <path d="M12 1C12.3 7.1 16.9 11.7 23 12C16.9 12.3 12.3 16.9 12 23C11.7 16.9 7.1 12.3 1 12C7.1 11.7 11.7 7.1 12 1Z" />
    </svg>
  );
}

const PROVIDERS = [
  {
    id: 'openai' as const,
    name: 'OpenAI ChatGPT',
    subtitle: 'GPT-4o mini / GPT-4o',
    badge: 'Popular',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'],
    accentBg: 'bg-emerald-950 text-emerald-400 dark:bg-emerald-500/20',
    Logo: OpenAILogo,
  },
  {
    id: 'anthropic' as const,
    name: 'Anthropic Claude',
    subtitle: 'Haiku (fast) / Sonnet',
    badge: 'Balanced',
    defaultModel: 'claude-3-5-haiku-latest',
    models: ['claude-3-5-haiku-latest', 'claude-3-5-sonnet-latest'],
    accentBg: 'bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300',
    Logo: AnthropicLogo,
  },
  {
    id: 'gemini' as const,
    name: 'Google Gemini',
    subtitle: 'Gemini 2.0 Flash',
    badge: 'Ultra-fast',
    defaultModel: 'gemini-2.0-flash',
    models: ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro'],
    accentBg: 'bg-blue-50 dark:bg-blue-500/15',
    Logo: GeminiLogo,
  },
];

export function SettingsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<'general' | 'users' | 'ai_logs'>('general');
  const [settings, setSettings] = useState<any>({
    aiProvider: 'openai',
    aiModel: 'gpt-4o-mini',
    openaiApiKey: '',
    anthropicApiKey: '',
    geminiApiKey: '',
    teamAlertPhone: '',
    optOutKeywordsText: '',
    handoffKeywordsText: '',
    estimatedCostEvolution: 0,
    estimatedCostCloudApi: 0.8,
  });
  const [keyStatus, setKeyStatus] = useState<any>({});
  const [users, setUsers] = useState<any[]>([]);
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'agent' });
  const [aiLogs, setAiLogs] = useState<any[]>([]);

  const load = async () => {
    const res = await apiFetch('/api/v1/settings');
    const s = res.settings;
    setKeyStatus({
      openai: s.openaiKeyConfigured,
      openaiMasked: s.openaiApiKeyMasked,
      anthropic: s.anthropicKeyConfigured,
      anthropicMasked: s.anthropicApiKeyMasked,
      gemini: s.geminiKeyConfigured,
      geminiMasked: s.geminiApiKeyMasked,
    });
    setSettings({
      aiProvider: s.aiProvider,
      aiModel: s.aiModel,
      openaiApiKey: '',
      anthropicApiKey: '',
      geminiApiKey: '',
      teamAlertPhone: s.teamAlertPhone || '',
      optOutKeywordsText: (s.optOutKeywords || []).join(', '),
      handoffKeywordsText: (s.handoffKeywords || []).join(', '),
      estimatedCostEvolution: s.estimatedCostEvolution ?? 0,
      estimatedCostCloudApi: s.estimatedCostCloudApi ?? 0.8,
    });
    apiFetch('/api/v1/settings/users').then((u) => setUsers(u.users || [])).catch(() => {});
    apiFetch('/api/v1/events/ai-logs').then((l) => setAiLogs(l.logs || [])).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: any = {
        aiProvider: settings.aiProvider,
        aiModel: settings.aiModel,
        teamAlertPhone: settings.teamAlertPhone || null,
        optOutKeywords: settings.optOutKeywordsText.split(',').map((x: string) => x.trim()).filter(Boolean),
        handoffKeywords: settings.handoffKeywordsText.split(',').map((x: string) => x.trim()).filter(Boolean),
        estimatedCostEvolution: Number(settings.estimatedCostEvolution),
        estimatedCostCloudApi: Number(settings.estimatedCostCloudApi),
      };
      if (settings.openaiApiKey.trim()) payload.openaiApiKey = settings.openaiApiKey.trim();
      if (settings.anthropicApiKey.trim()) payload.anthropicApiKey = settings.anthropicApiKey.trim();
      if (settings.geminiApiKey.trim()) payload.geminiApiKey = settings.geminiApiKey.trim();

      await apiFetch('/api/v1/settings', { method: 'PUT', body: JSON.stringify(payload) });
      toast('Settings saved securely');
      await load();
    } catch (err: any) {
      toast(err.message, 'error');
    }
  };

  const addUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/v1/settings/users', { method: 'POST', body: JSON.stringify(newUser) });
      setNewUser({ name: '', email: '', password: '', role: 'agent' });
      toast('Team user created');
      await load();
    } catch (err: any) {
      toast(err.message, 'error');
    }
  };

  const activeProviderMeta = PROVIDERS.find((p) => p.id === settings.aiProvider) || PROVIDERS[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--pw-ink)]">Settings &amp; AI Logs</h1>
          <p className="mt-1 text-sm text-[var(--pw-muted)]">
            Choose your AI engine (ChatGPT, Claude, or Gemini), manage encrypted API keys, keywords &amp; team access.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[var(--pw-border)] bg-[var(--pw-surface)] p-1">
          {([
            { id: 'general', label: 'AI & General' },
            { id: 'users', label: 'Users & Roles' },
            { id: 'ai_logs', label: 'AI Logs' },
          ] as const).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                tab === t.id
                  ? 'bg-[var(--pw-accent)] text-white shadow-sm'
                  : 'text-[var(--pw-muted)] hover:text-[var(--pw-ink)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'general' && (
        <form onSubmit={saveSettings} className="space-y-6">
          {/* Full-width AI Engine Selector */}
          <div className="card p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[var(--pw-ink)]">Active AI Engine</h2>
                <p className="text-xs text-[var(--pw-muted)]">
                  Powers automatic WhatsApp replies and single-page Knowledge Base auto-structuring.
                </p>
              </div>
              <Badge dot variant="emerald">
                <ShieldCheck className="h-3 w-3" /> AES-256 Encrypted Keys
              </Badge>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {PROVIDERS.map((p) => {
                const Logo = p.Logo;
                const selected = settings.aiProvider === p.id;
                const configured = Boolean(keyStatus[p.id]);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSettings({ ...settings, aiProvider: p.id, aiModel: p.defaultModel })}
                    className={`group relative flex flex-col justify-between rounded-2xl border p-5 text-left transition ${
                      selected
                        ? 'border-[#128C7E] bg-[var(--pw-accent-soft)] ring-2 ring-[#25D366]/25'
                        : 'border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] hover:border-[var(--pw-border-strong)]'
                    }`}
                  >
                    <div className="flex w-full items-start justify-between">
                      <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${p.accentBg}`}>
                        <Logo />
                      </div>
                      {selected ? (
                        <CheckCircle2 className="h-5 w-5 text-[#128C7E] dark:text-[#25D366]" />
                      ) : (
                        <span className="rounded-full border border-[var(--pw-border)] bg-[var(--pw-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--pw-muted)]">
                          {p.badge}
                        </span>
                      )}
                    </div>

                    <div className="mt-4">
                      <div className="text-sm font-extrabold text-[var(--pw-ink)]">{p.name}</div>
                      <div className="mt-0.5 text-xs text-[var(--pw-muted)]">{p.subtitle}</div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-[var(--pw-border)]/70 flex items-center justify-between text-[11px]">
                      <span className={configured ? 'font-semibold text-[var(--pw-success)]' : 'text-[var(--pw-muted)]'}>
                        {configured ? 'API Key Connected' : 'Not configured yet'}
                      </span>
                      {selected && <span className="font-bold text-[#128C7E] dark:text-[#25D366]">Active</span>}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Model & API Keys grid */}
            <div className="grid gap-4 pt-2 md:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="label">Active Model</label>
                <select
                  className="input font-mono text-xs"
                  value={activeProviderMeta.models.includes(settings.aiModel) ? settings.aiModel : settings.aiModel}
                  onChange={(e) => setSettings({ ...settings, aiModel: e.target.value })}
                >
                  {activeProviderMeta.models.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label flex items-center gap-1.5">
                  <KeyRound className="h-3 w-3" /> OpenAI (ChatGPT) API Key
                  {keyStatus.openai && <span className="text-[var(--pw-success)]">({keyStatus.openaiMasked})</span>}
                </label>
                <input
                  type="password"
                  className="input text-xs font-mono"
                  placeholder="sk-proj-... (leave blank to keep)"
                  value={settings.openaiApiKey}
                  onChange={(e) => setSettings({ ...settings, openaiApiKey: e.target.value })}
                />
              </div>

              <div>
                <label className="label flex items-center gap-1.5">
                  <KeyRound className="h-3 w-3" /> Anthropic API Key
                  {keyStatus.anthropic && <span className="text-[var(--pw-success)]">({keyStatus.anthropicMasked})</span>}
                </label>
                <input
                  type="password"
                  className="input text-xs font-mono"
                  placeholder="sk-ant-... (leave blank to keep)"
                  value={settings.anthropicApiKey}
                  onChange={(e) => setSettings({ ...settings, anthropicApiKey: e.target.value })}
                />
              </div>

              <div>
                <label className="label flex items-center gap-1.5">
                  <KeyRound className="h-3 w-3" /> Google Gemini API Key
                  {keyStatus.gemini && <span className="text-[var(--pw-success)]">({keyStatus.geminiMasked})</span>}
                </label>
                <input
                  type="password"
                  className="input text-xs font-mono"
                  placeholder="AIza... (leave blank to keep)"
                  value={settings.geminiApiKey}
                  onChange={(e) => setSettings({ ...settings, geminiApiKey: e.target.value })}
                />
              </div>

              <div>
                <label className="label">Team Alert WhatsApp Number</label>
                <input
                  className="input text-xs tabular-nums"
                  placeholder="+919876543210"
                  value={settings.teamAlertPhone}
                  onChange={(e) => setSettings({ ...settings, teamAlertPhone: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Cost Evolution (₹)</label>
                  <input type="number" step="0.01" className="input text-xs tabular-nums" value={settings.estimatedCostEvolution} onChange={(e) => setSettings({ ...settings, estimatedCostEvolution: e.target.value })} />
                </div>
                <div>
                  <label className="label">Cost Cloud API (₹)</label>
                  <input type="number" step="0.01" className="input text-xs tabular-nums" value={settings.estimatedCostCloudApi} onChange={(e) => setSettings({ ...settings, estimatedCostCloudApi: e.target.value })} />
                </div>
              </div>
            </div>
          </div>

          {/* Keywords Card */}
          <div className="card p-6 grid gap-5 md:grid-cols-2">
            <div>
              <label className="label">Opt-Out Keywords (comma-separated, EN / HI / Hinglish)</label>
              <textarea
                className="input text-xs leading-relaxed"
                rows={3}
                value={settings.optOutKeywordsText}
                onChange={(e) => setSettings({ ...settings, optOutKeywordsText: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Human Handoff Trigger Keywords (comma-separated)</label>
              <textarea
                className="input text-xs leading-relaxed"
                rows={3}
                value={settings.handoffKeywordsText}
                onChange={(e) => setSettings({ ...settings, handoffKeywordsText: e.target.value })}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="btn-primary h-10 px-6 text-sm font-bold">
              <Save className="h-4 w-4" /> Save All Settings
            </button>
          </div>
        </form>
      )}

      {tab === 'users' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="card overflow-hidden">
            <div className="border-b border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] px-5 py-3 text-xs font-bold uppercase tracking-wide text-[var(--pw-muted)]">
              Team Accounts
            </div>
            <div className="divide-y divide-[var(--pw-border)]">
              {users.map((u) => (
                <div key={u.id} className="flex items-center justify-between px-5 py-3.5 text-sm">
                  <div>
                    <div className="font-bold text-[var(--pw-ink)]">{u.name}</div>
                    <div className="text-xs text-[var(--pw-muted)]">{u.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={u.role === 'admin' ? 'emerald' : 'slate'}>{u.role}</Badge>
                    <button
                      onClick={async () => {
                        if (!confirm(`Delete ${u.email}?`)) return;
                        await apiFetch(`/api/v1/settings/users/${u.id}`, { method: 'DELETE' });
                        toast('User removed', 'info');
                        load();
                      }}
                      className="rounded-lg p-1.5 text-[var(--pw-muted)] hover:bg-[var(--pw-danger-soft)] hover:text-[var(--pw-danger)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={addUser} className="card p-6 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-[var(--pw-ink)]">Add Team Member</h3>
            <input className="input" placeholder="Full Name" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} required />
            <input type="email" className="input" placeholder="Email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} required />
            <input type="password" className="input" placeholder="Password (min 8 chars)" minLength={8} value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} required />
            <select className="input" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
              <option value="agent">Agent (Inbox &amp; Carts)</option>
              <option value="admin">Admin (Full Access)</option>
            </select>
            <button type="submit" className="btn-primary w-full py-2.5"><Plus className="h-4 w-4" /> Create User</button>
          </form>
        </div>
      )}

      {tab === 'ai_logs' && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--pw-surface-subtle)] text-[10.5px] font-bold uppercase tracking-wider text-[var(--pw-muted)]">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Customer Message</th>
                  <th className="px-4 py-3">AI Reply</th>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3 text-right">Conf</th>
                  <th className="px-4 py-3">Handoff</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--pw-border)]">
                {aiLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-[var(--pw-surface-subtle)]">
                    <td className="px-4 py-3 text-[var(--pw-muted)] whitespace-nowrap tabular-nums">
                      {new Date(l.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 max-w-xs font-medium text-[var(--pw-ink)]">{l.userMessage}</td>
                    <td className="px-4 py-3 max-w-xs text-[var(--pw-ink-secondary)]">{l.replyText}</td>
                    <td className="px-4 py-3 font-mono text-[11px]">{l.model}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{l.confidence?.toFixed(2) ?? '—'}</td>
                    <td className="px-4 py-3">
                      {l.shouldHandoff ? <Badge dot variant="rose">Yes</Badge> : <Badge dot variant="emerald">No</Badge>}
                    </td>
                  </tr>
                ))}
                {aiLogs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[var(--pw-muted)]">No AI logs recorded yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
