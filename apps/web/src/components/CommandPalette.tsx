import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  Code2,
  Globe,
  MessageSquare,
  Search,
  Settings,
  ShoppingCart,
  Smartphone,
  Workflow,
  ArrowRight,
} from 'lucide-react';

const commands = [
  { label: 'Overview & Analytics', desc: 'KPIs, recovery rate, daily charts & revenue', to: '/', icon: BarChart3 },
  { label: 'Shared Inbox', desc: 'Customer threads, AI takeover & live replies', to: '/inbox', icon: MessageSquare },
  { label: 'Abandoned Carts', desc: 'Filter carts, view timeline & recover manually', to: '/carts', icon: ShoppingCart },
  { label: 'Connected Sites', desc: 'Manage tenants, API keys, HMAC & sandbox mode', to: '/sites', icon: Globe },
  { label: 'WhatsApp Accounts', desc: 'Scan Evolution QR code & Meta Cloud API settings', to: '/accounts', icon: Smartphone },
  { label: 'Recovery Sequences', desc: 'Edit follow-up steps, delays & variants', to: '/sequences', icon: Workflow },
  { label: 'Brand & Knowledge', desc: 'Configure AI voice, policies & FAQs', to: '/knowledge', icon: BookOpen },
  { label: 'Integration Guide', desc: 'Copy-paste Node.js & cURL webhook snippets', to: '/integration', icon: Code2 },
  { label: 'Settings & AI Logs', desc: 'AI models, API keys, opt-out keywords & users', to: '/settings', icon: Settings },
];

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  if (!open) return null;

  const filtered = commands.filter(
    (c) =>
      c.label.toLowerCase().includes(query.toLowerCase()) ||
      c.desc.toLowerCase().includes(query.toLowerCase())
  );

  const go = (to: string) => {
    navigate(to);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center bg-black/50 p-4 pt-[14vh] backdrop-blur-[2px]" onClick={onClose}>
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--pw-border)] bg-[var(--pw-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--pw-border)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--pw-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any screen..."
            className="w-full bg-transparent text-sm text-[var(--pw-ink)] outline-none placeholder:text-[var(--pw-muted)]"
          />
          <kbd className="rounded border border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--pw-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.to}
                onClick={() => go(item.to)}
                className="group flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition hover:bg-[var(--pw-surface-subtle)]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--pw-border)] bg-[var(--pw-surface)] text-[var(--pw-muted)] group-hover:border-[var(--pw-accent-border)] group-hover:text-[var(--pw-accent)]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[var(--pw-ink)]">{item.label}</div>
                    <div className="text-[11px] text-[var(--pw-muted)]">{item.desc}</div>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-[var(--pw-muted)] opacity-0 transition group-hover:opacity-100" />
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="px-4 py-8 text-center text-xs text-[var(--pw-muted)]">
              No screens match “{query}”
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
