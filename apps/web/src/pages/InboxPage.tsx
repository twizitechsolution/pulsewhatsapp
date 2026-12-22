import { useEffect, useState } from 'react';
import { Bot, CheckCheck, MessageSquare, Search, Send, ShoppingCart, UserCheck } from 'lucide-react';
import { apiFetch } from '../api/client';
import { Badge } from '../components/Badge';
import { useToast } from '../components/ToastProvider';

function initials(name?: string, phone?: string) {
  const src = (name || phone || '?').trim();
  const parts = src.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

const quickReplies = [
  'Yes, Cash on Delivery (COD) is available across India!',
  'Your order ships within 24 hours and arrives in 3–5 days.',
  'Easy 7-day return & exchange is included on every order.',
];

export function InboxPage() {
  const { toast } = useToast();
  const [conversations, setConversations] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [active, setActive] = useState<any>(null);
  const [filterOwner, setFilterOwner] = useState('');
  const [search, setSearch] = useState('');
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  const loadList = async () => {
    const qs = new URLSearchParams();
    if (filterOwner) qs.set('owner', filterOwner);
    if (search) qs.set('search', search);
    const res = await apiFetch(`/api/v1/conversations?${qs}`);
    setConversations(res.conversations || []);
  };

  const loadThread = async (id: string) => {
    setSelectedId(id);
    const res = await apiFetch(`/api/v1/conversations/${id}`);
    setActive(res.conversation);
  };

  useEffect(() => {
    loadList();
  }, [filterOwner]);

  useEffect(() => {
    const timer = setInterval(() => {
      loadList();
      if (selectedId) loadThread(selectedId);
    }, 8000);
    return () => clearInterval(timer);
  }, [selectedId, filterOwner]);

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reply.trim() || !selectedId) return;
    setSending(true);
    try {
      await apiFetch(`/api/v1/conversations/${selectedId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body: reply }),
      });
      setReply('');
      toast('Reply sent (AI paused for this chat)');
      await loadThread(selectedId);
      await loadList();
    } catch (err: any) {
      toast(err.message, 'error');
    } finally {
      setSending(false);
    }
  };

  const toggleOwner = async () => {
    if (!active) return;
    const action = active.owner === 'ai' ? 'takeover' : 'handback';
    await apiFetch(`/api/v1/conversations/${active.id}/${action}`, { method: 'POST' });
    toast(action === 'takeover' ? 'You took over from AI' : 'Conversation handed back to AI', 'info');
    await loadThread(active.id);
    await loadList();
  };

  return (
    <div className="flex h-[calc(100vh-5.2rem)] overflow-hidden rounded-2xl border border-[var(--pw-border)] bg-[var(--pw-surface)] shadow-sm">
      {/* Left Conversation List */}
      <div className="flex w-80 shrink-0 flex-col border-r border-[var(--pw-border)]">
        <div className="space-y-2.5 border-b border-[var(--pw-border)] p-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[var(--pw-ink)]">Shared Inbox</h2>
            <span className="rounded-full bg-[var(--pw-surface-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--pw-muted)] tabular-nums">
              {conversations.length}
            </span>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--pw-muted)]" />
            <input
              className="input py-1.5 pl-8 text-xs"
              placeholder="Search customer or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadList()}
            />
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[var(--pw-surface-subtle)] p-0.5">
            {[
              { id: '', label: 'All' },
              { id: 'ai', label: 'AI' },
              { id: 'human', label: 'Human' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterOwner(tab.id)}
                className={`rounded-md py-1 text-[11px] font-semibold transition ${
                  filterOwner === tab.id
                    ? 'bg-[var(--pw-surface)] text-[var(--pw-ink)] shadow-sm'
                    : 'text-[var(--pw-muted)] hover:text-[var(--pw-ink)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--pw-border)]">
          {conversations.map((conv) => {
            const isSelected = selectedId === conv.id;
            return (
              <button
                key={conv.id}
                onClick={() => loadThread(conv.id)}
                className={`flex w-full items-start gap-3 p-3.5 text-left transition hover:bg-[var(--pw-surface-subtle)] ${
                  isSelected ? 'bg-[var(--pw-accent-soft)]' : ''
                }`}
              >
                <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--pw-surface-subtle)] text-[11px] font-bold text-[var(--pw-ink)] ring-1 ring-[var(--pw-border)]">
                  {initials(conv.customerName, conv.phone)}
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--pw-surface)] ${
                      conv.owner === 'human' ? 'bg-[var(--pw-danger)]' : 'bg-[var(--pw-success)]'
                    }`}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-[var(--pw-ink)]">
                      {conv.customerName || conv.phone}
                    </span>
                    <Badge variant={conv.owner === 'human' ? 'rose' : 'emerald'}>
                      {conv.owner === 'human' ? 'Human' : 'AI'}
                    </Badge>
                  </div>
                  <div className="mt-0.5 truncate text-[10.5px] text-[var(--pw-muted)] tabular-nums">
                    {conv.site?.name} · {conv.phone}
                  </div>
                  <div className="mt-1 truncate text-[11.5px] text-[var(--pw-ink-secondary)]">
                    {conv.lastMessagePreview || 'No messages yet'}
                  </div>
                </div>
              </button>
            );
          })}
          {conversations.length === 0 && (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <MessageSquare className="mb-2 h-6 w-6 text-[var(--pw-muted)]" />
              <div className="text-xs font-semibold text-[var(--pw-ink)]">No conversations yet</div>
              <div className="mt-0.5 text-[11px] text-[var(--pw-muted)]">Customer replies will appear here automatically.</div>
            </div>
          )}
        </div>
      </div>

      {/* Right Chat Thread */}
      <div className="flex min-w-0 flex-1 flex-col">
        {active ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--pw-border)] px-5 py-3">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--pw-accent-soft)] text-xs font-bold text-[var(--pw-accent)]">
                  {initials(active.customerName, active.phone)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[var(--pw-ink)]">{active.customerName || active.phone}</span>
                    <Badge dot variant={active.owner === 'human' ? 'rose' : 'emerald'}>
                      {active.owner === 'human' ? (
                        <><UserCheck className="h-3 w-3" /> Human</>
                      ) : (
                        <><Bot className="h-3 w-3" /> AI Active</>
                      )}
                    </Badge>
                    {active.site?.sandboxMode && <Badge variant="violet">Sandbox</Badge>}
                  </div>
                  <div className="text-[11px] text-[var(--pw-muted)] tabular-nums">
                    {active.phone} · {active.site?.name}
                    {active.cart && (
                      <span className="ml-2 inline-flex items-center gap-1 font-semibold text-[var(--pw-accent)]">
                        <ShoppingCart className="h-3 w-3" /> ₹{Number(active.cart.cartTotal).toLocaleString('en-IN')} ({active.cart.status})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <button
                onClick={toggleOwner}
                className={active.owner === 'ai' ? 'btn-secondary' : 'btn-primary'}
              >
                {active.owner === 'ai' ? 'Take Over from AI' : 'Hand Back to AI'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-[var(--pw-chat-bg)] p-5 space-y-3">
              {(active.messages || []).map((m: any) => {
                const isOutbound = m.direction === 'outbound';
                return (
                  <div key={m.id} className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-[13px] shadow-sm ${
                        isOutbound
                          ? 'rounded-tr-sm bg-[var(--pw-chat-out)] text-[var(--pw-ink)]'
                          : 'rounded-tl-sm bg-[var(--pw-chat-in)] text-[var(--pw-ink)] border border-[var(--pw-border)]'
                      }`}
                    >
                      <div className="mb-1 flex items-center gap-2 text-[9.5px] font-bold uppercase tracking-wider text-[var(--pw-muted)]">
                        <span>{m.senderType}</span>
                        {m.isSandbox && <span className="text-[var(--pw-violet)]">sandbox</span>}
                      </div>
                      <div className="whitespace-pre-wrap leading-relaxed">{m.body}</div>
                      <div className="mt-1.5 flex items-center justify-end gap-1 text-[10px] text-[var(--pw-muted)] tabular-nums">
                        <span>{new Date(m.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                        {isOutbound && <CheckCheck className="h-3 w-3 text-[var(--pw-accent)]" />}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Quick replies bar */}
            <div className="flex gap-1.5 overflow-x-auto border-t border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] px-3 py-2">
              {quickReplies.map((qr, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setReply(qr)}
                  className="shrink-0 rounded-full border border-[var(--pw-border)] bg-[var(--pw-surface)] px-3 py-1 text-[11px] font-medium text-[var(--pw-ink-secondary)] transition hover:border-[var(--pw-accent-border)] hover:text-[var(--pw-accent)]"
                >
                  {qr}
                </button>
              ))}
            </div>

            <form onSubmit={sendReply} className="flex items-center gap-2 border-t border-[var(--pw-border)] bg-[var(--pw-surface)] p-3">
              <input
                className="input flex-1"
                placeholder="Write a human reply (automatically pauses AI for this chat)..."
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
              <button type="submit" disabled={sending || !reply.trim()} className="btn-primary h-10 px-5">
                <Send className="h-4 w-4" /> Send
              </button>
            </form>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center text-center p-8">
            <img src="/brand-logo.svg" alt="Pulse WhatsApp" className="mb-4 h-12 w-12 rounded-2xl shadow-sm" />
            <div className="text-sm font-bold text-[var(--pw-ink)]">Select a conversation</div>
            <div className="mt-1 max-w-xs text-xs text-[var(--pw-muted)]">
              View full WhatsApp history, inspect AI responses, or take over directly from your team dashboard.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
