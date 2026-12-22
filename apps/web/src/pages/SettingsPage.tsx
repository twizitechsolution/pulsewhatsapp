import { useEffect, useState } from 'react';
import { Bot, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import { Badge } from '../components/Badge';
import { useToast } from '../components/ToastProvider';

export function SettingsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<'general' | 'users' | 'ai_logs'>('general');
  const [settings, setSettings] = useState<any>({
    aiProvider: 'anthropic',
    aiModel: 'claude-3-5-haiku-latest',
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
      anthropic: s.anthropicKeyConfigured,
      anthropicMasked: s.anthropicApiKeyMasked,
      gemini: s.geminiKeyConfigured,
      geminiMasked: s.geminiApiKeyMasked,
    });
    setSettings({
      aiProvider: s.aiProvider,
      aiModel: s.aiModel,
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--pw-ink)]">Settings &amp; AI Logs</h1>
        <p className="mt-1 text-sm text-[var(--pw-muted)]">
          Configure swappable AI models, AES-256 encrypted keys, multilingual keywords, and team access.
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

      {tab === 'general' && (
        <form onSubmit={saveSettings} className="card max-w-3xl p-6 space-y-6">
          {/* Provider selector cards */}
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { id: 'anthropic', title: 'Anthropic Claude', desc: 'Haiku (default, ultra-fast) or Sonnet', defaultModel: 'claude-3-5-haiku-latest', icon: Bot },
              { id: 'gemini', title: 'Google Gemini', desc: 'Gemini 2.0 Flash for low-latency chat', defaultModel: 'gemini-2.0-flash', icon: Sparkles },
            ].map((p) => {
              const Icon = p.icon;
              const selected = settings.aiProvider === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSettings({ ...settings, aiProvider: p.id, aiModel: p.defaultModel })}
                  className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${
                    selected
                      ? 'border-[var(--pw-accent)] bg-[var(--pw-accent-soft)]'
                      : 'border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] hover:border-[var(--pw-border-strong)]'
                  }`}
                >
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${selected ? 'bg-[var(--pw-accent)] text-white' : 'bg-[var(--pw-surface)] text-[var(--pw-muted)]'}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[var(--pw-ink)]">{p.title}</div>
                    <div className="text-[11px] text-[var(--pw-muted)]">{p.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Model Name</label>
              <input className="input font-mono text-xs" value={settings.aiModel} onChange={(e) => setSettings({ ...settings, aiModel: e.target.value })} />
            </div>
            <div>
              <label className="label">Team Alert WhatsApp Number</label>
              <input className="input" placeholder="+919876543210" value={settings.teamAlertPhone} onChange={(e) => setSettings({ ...settings, teamAlertPhone: e.target.value })} />
            </div>
            <div>
              <label className="label">
                Anthropic API Key {keyStatus.anthropic && <span className="ml-1 text-[var(--pw-success)]">({keyStatus.anthropicMasked})</span>}
              </label>
              <input type="password" className="input" placeholder="sk-ant-... (leave blank to keep)" value={settings.anthropicApiKey} onChange={(e) => setSettings({ ...settings, anthropicApiKey: e.target.value })} />
            </div>
            <div>
              <label className="label">
                Gemini API Key {keyStatus.gemini && <span className="ml-1 text-[var(--pw-success)]">({keyStatus.geminiMasked})</span>}
              </label>
              <input type="password" className="input" placeholder="AIza... (leave blank to keep)" value={settings.geminiApiKey} onChange={(e) => setSettings({ ...settings, geminiApiKey: e.target.value })} />
            </div>
            <div>
              <label className="label">Cost / Msg — Evolution (₹)</label>
              <input type="number" step="0.01" className="input tabular-nums" value={settings.estimatedCostEvolution} onChange={(e) => setSettings({ ...settings, estimatedCostEvolution: e.target.value })} />
            </div>
            <div>
              <label className="label">Cost / Msg — Cloud API (₹)</label>
              <input type="number" step="0.01" className="input tabular-nums" value={settings.estimatedCostCloudApi} onChange={(e) => setSettings({ ...settings, estimatedCostCloudApi: e.target.value })} />
            </div>
          </div>

          <div>
            <label className="label">Opt-Out Keywords (comma-separated, EN/HI/Hinglish)</label>
            <textarea className="input text-xs" rows={2} value={settings.optOutKeywordsText} onChange={(e) => setSettings({ ...settings, optOutKeywordsText: e.target.value })} />
          </div>
          <div>
            <label className="label">Handoff Trigger Keywords (comma-separated)</label>
            <textarea className="input text-xs" rows={2} value={settings.handoffKeywordsText} onChange={(e) => setSettings({ ...settings, handoffKeywordsText: e.target.value })} />
          </div>

          <div className="flex justify-end">
            <button type="submit" className="btn-primary h-9 px-5"><Save className="h-3.5 w-3.5" /> Save Settings</button>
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

          <form onSubmit={addUser} className="card p-5 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-[var(--pw-ink)]">Add Team Member</h3>
            <input className="input" placeholder="Full Name" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} required />
            <input type="email" className="input" placeholder="Email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} required />
            <input type="password" className="input" placeholder="Password (min 8 chars)" minLength={8} value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} required />
            <select className="input" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
              <option value="agent">Agent (Inbox &amp; Carts)</option>
              <option value="admin">Admin (Full Access)</option>
            </select>
            <button type="submit" className="btn-primary w-full"><Plus className="h-4 w-4" /> Create User</button>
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
