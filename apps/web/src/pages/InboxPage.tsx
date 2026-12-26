import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCheck,
  Clock,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  LayoutTemplate,
  MessageSquare,
  Paperclip,
  Search,
  Send,
  ShoppingCart,
  UserCheck,
  X,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useToast } from '../components/ToastProvider';

const AVATAR_COLORS = [
  'bg-emerald-500 text-white',
  'bg-sky-500 text-white',
  'bg-pink-500 text-white',
  'bg-amber-500 text-white',
  'bg-violet-500 text-white',
  'bg-teal-500 text-white',
  'bg-rose-500 text-white',
  'bg-indigo-500 text-white',
];

function avatarColor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function initials(name?: string, phone?: string) {
  const src = (name || phone || '?').replace(/^\+/, '').trim();
  const parts = src.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

function relativeTime(dateStr?: string | null) {
  if (!dateStr) return '';
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function formatDateDivider(dateStr: string) {
  const d = new Date(dateStr);
  const now = new Date();
  const todayKey = now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === todayKey) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

function detectMediaKind(url?: string | null, body?: string | null): 'image' | 'video' | 'audio' | 'document' | null {
  if (!url) return null;
  const u = url.toLowerCase();
  if (/\.(jpe?g|png|webp|gif)(\?|$)/.test(u)) return 'image';
  if (/\.(mp4|webm|mov|3gp)(\?|$)/.test(u)) return 'video';
  if (/\.(ogg|mp3|m4a|wav|aac)(\?|$)/.test(u)) return 'audio';
  if (/\.(pdf|docx?|xlsx?|csv|txt)(\?|$)/.test(u)) return 'document';
  if (body?.startsWith('📷')) return 'image';
  if (body?.startsWith('🎥')) return 'video';
  if (body?.startsWith('🎵')) return 'audio';
  return 'document';
}

function fileNameFromUrl(url: string, body?: string) {
  if (body?.startsWith('📄 ')) return body.slice(2).trim();
  try {
    return decodeURIComponent(url.split('/').pop()?.split('?')[0] || 'document');
  } catch {
    return 'document';
  }
}

function resolveMediaSrc(url: string) {
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
  return url;
}

function isPlaceholderCaption(body?: string | null) {
  const b = (body || '').trim();
  return (
    !b ||
    b === '📷 Image' ||
    b === '🎥 Video' ||
    b === '🎵 Audio message' ||
    b === '📄 Document' ||
    b === 'Sticker' ||
    b.startsWith('📄 ')
  );
}

interface PendingAttachment {
  url: string;
  relativeUrl: string;
  mediaType: 'image' | 'video' | 'audio' | 'document';
  fileName: string;
  mimeType: string;
}

export function InboxPage() {
  const { toast } = useToast();
  const [conversations, setConversations] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [active, setActive] = useState<any>(null);
  const [filterOwner, setFilterOwner] = useState('');
  const [search, setSearch] = useState('');
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplLang, setTplLang] = useState('en');
  const [tplParams, setTplParams] = useState('');
  const [sendingTemplate, setSendingTemplate] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const lastMsgCountRef = useRef(0);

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
    }, 6000);
    return () => clearInterval(timer);
  }, [selectedId, filterOwner]);

  useEffect(() => {
    const count = active?.messages?.length || 0;
    if (count > lastMsgCountRef.current) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    lastMsgCountRef.current = count;
  }, [active?.id, active?.messages?.length]);

  const isCloudApi = active?.site?.accountMapping?.whatsappAccount?.provider === 'cloud_api';

  const sessionInfo = useMemo(() => {
    if (!active || !isCloudApi) return { expired: false, hoursLeft: 24 };
    if (!active.lastInboundAt) return { expired: true, hoursLeft: 0 };
    const elapsedMs = Date.now() - new Date(active.lastInboundAt).getTime();
    const limitMs = 24 * 60 * 60 * 1000;
    if (elapsedMs >= limitMs) return { expired: true, hoursLeft: 0 };
    return { expired: false, hoursLeft: Math.max(1, Math.ceil((limitMs - elapsedMs) / 3600000)) };
  }, [active, isCloudApi]);

  const siteSequenceSteps: any[] = active?.site?.sequences?.[0]?.steps || [];

  const openTemplateModal = () => {
    const firstTpl = siteSequenceSteps.find((s) => s.templateName);
    if (firstTpl) {
      setTplName(firstTpl.templateName || '');
      setTplLang(firstTpl.templateLanguage || 'en');
      const defaults = (firstTpl.templateParams || []).map((k: string) => {
        if (k === 'customer_name') return active?.customerName || 'Customer';
        if (k === 'first_name') return (active?.customerName || 'Customer').split(/\s+/)[0];
        if (k === 'site_name' || k === 'company_name') return active?.site?.name || '';
        if (k === 'product_name') return 'Order';
        if (k === 'cart_total') {
          return active?.cart ? `${active.cart.currency || 'INR'} ${active.cart.cartTotal}` : 'INR 0';
        }
        if (k === 'recovery_url') return active?.cart?.recoveryUrl || '';
        return k;
      });
      setTplParams(defaults.join(', '));
    }
    setTemplateModalOpen(true);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      toast('File too large (max 15 MB)', 'error');
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.readAsDataURL(file);
      });

      const uploaded = await apiFetch('/api/v1/media/upload', {
        method: 'POST',
        body: JSON.stringify({ dataUrl, fileName: file.name, mimeType: file.type }),
      });
      setAttachment(uploaded);
      toast(`${file.name} attached`, 'info');
    } catch (err: any) {
      toast(err.message || 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!reply.trim() && !attachment) || !selectedId) return;
    setSending(true);
    try {
      await apiFetch(`/api/v1/conversations/${selectedId}/reply`, {
        method: 'POST',
        body: JSON.stringify({
          body: reply.trim(),
          ...(attachment
            ? {
                mediaUrl: attachment.url,
                mediaType: attachment.mediaType,
                fileName: attachment.fileName,
              }
            : {}),
        }),
      });
      setReply('');
      setAttachment(null);
      toast('Reply sent');
      await loadThread(selectedId);
      await loadList();
    } catch (err: any) {
      toast(err.message || 'Failed to send reply', 'error');
    } finally {
      setSending(false);
    }
  };

  const sendTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !selectedId) return;
    setSendingTemplate(true);
    try {
      const bodyParams = tplParams
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      const matchingStep = siteSequenceSteps.find((s) => s.templateName === tplName.trim());
      let previewBody = '';
      if (matchingStep?.variants?.[0]) {
        previewBody = String(matchingStep.variants[0]);
        const keys: string[] = matchingStep.templateParams || [];
        keys.forEach((k, i) => {
          previewBody = previewBody.replace(new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, 'gi'), bodyParams[i] || '');
        });
      }

      await apiFetch(`/api/v1/conversations/${selectedId}/send-template`, {
        method: 'POST',
        body: JSON.stringify({
          templateName: tplName.trim(),
          languageCode: tplLang.trim() || 'en',
          bodyParams,
          previewBody,
        }),
      });
      toast(`Template "${tplName.trim()}" sent`);
      setTemplateModalOpen(false);
      await loadThread(selectedId);
      await loadList();
    } catch (err: any) {
      toast(err.message || 'Failed to send template', 'error');
    } finally {
      setSendingTemplate(false);
    }
  };

  const setOwnerMode = async (mode: 'ai' | 'human') => {
    if (!active || active.owner === mode) return;
    const action = mode === 'human' ? 'takeover' : 'handback';
    await apiFetch(`/api/v1/conversations/${active.id}/${action}`, { method: 'POST' });
    toast(mode === 'human' ? 'Switched to Human Mode (AI paused)' : 'Switched to AI Mode', 'info');
    await loadThread(active.id);
    await loadList();
  };

  // Group messages with date dividers
  const messagesWithDividers = useMemo(() => {
    const out: Array<{ type: 'divider'; label: string; key: string } | { type: 'msg'; msg: any; key: string }> = [];
    let lastDay = '';
    for (const m of active?.messages || []) {
      const dayKey = new Date(m.createdAt).toDateString();
      if (dayKey !== lastDay) {
        lastDay = dayKey;
        out.push({ type: 'divider', label: formatDateDivider(m.createdAt), key: `div-${dayKey}` });
      }
      out.push({ type: 'msg', msg: m, key: m.id });
    }
    return out;
  }, [active?.messages]);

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
            const colorClass = avatarColor(conv.phone || conv.id);
            return (
              <button
                key={conv.id}
                onClick={() => loadThread(conv.id)}
                className={`flex w-full items-start gap-3 px-3.5 py-3 text-left transition hover:bg-[var(--pw-surface-subtle)] ${
                  isSelected ? 'bg-[var(--pw-accent-soft)]' : ''
                }`}
              >
                <div className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold shadow-sm ${colorClass}`}>
                  {initials(conv.customerName, conv.phone)}
                  <span
                    title="WhatsApp"
                    className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#25D366] text-[8px] font-bold text-white ring-2 ring-[var(--pw-surface)]"
                  >
                    W
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] font-bold text-[var(--pw-ink)]">
                      {conv.customerName || conv.phone}
                    </span>
                    <span className="shrink-0 text-[10.5px] text-[var(--pw-muted)] tabular-nums">
                      {relativeTime(conv.lastMessageAt || conv.updatedAt)}
                    </span>
                  </div>

                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="truncate text-[11.5px] text-[var(--pw-ink-secondary)]">
                      {conv.lastMessagePreview || 'No messages yet'}
                    </span>
                    {conv.unreadCount > 0 && (
                      <span className="flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-full bg-[#25D366] px-1 text-[10px] font-bold text-white tabular-nums">
                        {conv.unreadCount}
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    <span className="rounded bg-[var(--pw-surface-subtle)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--pw-muted)]">
                      {conv.site?.name}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9.5px] font-semibold ${
                        conv.owner === 'human'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                      }`}
                    >
                      {conv.owner === 'human' ? 'Human Mode' : 'Bot Mode'}
                    </span>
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
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--pw-border)] bg-[var(--pw-surface)] px-5 py-3">
              <div className="flex items-center gap-3">
                <div className={`relative flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold shadow-sm ${avatarColor(active.phone || active.id)}`}>
                  {initials(active.customerName, active.phone)}
                  <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#25D366] text-[8px] font-bold text-white ring-2 ring-[var(--pw-surface)]">
                    W
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[var(--pw-ink)]">
                      {active.customerName || active.phone}
                    </span>
                    {active.site?.sandboxMode && (
                      <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">Sandbox</span>
                    )}
                    {isCloudApi && !sessionInfo.expired && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                        24h window · {sessionInfo.hoursLeft}h left
                      </span>
                    )}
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

              {/* Bot Mode / Human Mode Segmented Toggle */}
              <div className="inline-flex rounded-xl border border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] p-0.5">
                <button
                  onClick={() => setOwnerMode('ai')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active.owner === 'ai'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-[var(--pw-muted)] hover:text-[var(--pw-ink)]'
                  }`}
                >
                  <Bot className="h-3.5 w-3.5" /> Bot Mode
                </button>
                <button
                  onClick={() => setOwnerMode('human')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active.owner === 'human'
                      ? 'bg-amber-500 text-white shadow-sm'
                      : 'text-[var(--pw-muted)] hover:text-[var(--pw-ink)]'
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5" /> Human Mode
                </button>
              </div>
            </div>

            {/* Messages Canvas */}
            <div className="flex-1 overflow-y-auto bg-[var(--pw-chat-bg)] px-5 py-4 space-y-2.5">
              {messagesWithDividers.map((item) => {
                if (item.type === 'divider') {
                  return (
                    <div key={item.key} className="my-3 flex justify-center">
                      <span className="rounded-lg bg-[var(--pw-surface)]/90 px-3 py-1 text-[11px] font-semibold text-[var(--pw-muted)] shadow-sm">
                        {item.label}
                      </span>
                    </div>
                  );
                }

                const m = item.msg;
                const isOutbound = m.direction === 'outbound';
                const mediaKind = detectMediaKind(m.mediaUrl, m.body);
                const mediaSrc = m.mediaUrl ? resolveMediaSrc(m.mediaUrl) : null;
                const showCaption = !mediaSrc || !isPlaceholderCaption(m.body);
                const timeStr = new Date(m.createdAt).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true,
                });

                return (
                  <div key={item.key} className={`flex flex-col ${isOutbound ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[72%] overflow-hidden rounded-2xl shadow-sm ${
                        isOutbound
                          ? 'rounded-tr-sm bg-[#d9fdd3] text-slate-900 dark:bg-[#005c4b] dark:text-slate-50'
                          : 'rounded-tl-sm border border-[var(--pw-border)] bg-[var(--pw-surface)] text-[var(--pw-ink)]'
                      }`}
                    >
                      {/* Media Content */}
                      {mediaSrc && mediaKind === 'image' && (
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(mediaSrc)}
                          className="block w-full overflow-hidden bg-black/5"
                        >
                          <img
                            src={mediaSrc}
                            alt="WhatsApp image"
                            className="max-h-72 w-full max-w-xs object-cover transition hover:opacity-95"
                          />
                        </button>
                      )}

                      {mediaSrc && mediaKind === 'video' && (
                        <div className="bg-black">
                          <video src={mediaSrc} controls className="max-h-72 max-w-xs" />
                        </div>
                      )}

                      {mediaSrc && mediaKind === 'audio' && (
                        <div className="px-3 pt-2.5">
                          <audio src={mediaSrc} controls className="w-64 max-w-full" />
                        </div>
                      )}

                      {mediaSrc && mediaKind === 'document' && (
                        <a
                          href={mediaSrc}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-3 px-3.5 py-2.5 transition hover:bg-black/5"
                        >
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-600">
                            <FileText className="h-5 w-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold">{fileNameFromUrl(mediaSrc, m.body)}</div>
                            <div className="text-[10px] opacity-70">Tap to open / download</div>
                          </div>
                          <Download className="h-4 w-4 shrink-0 opacity-70" />
                        </a>
                      )}

                      {/* Text Body */}
                      {showCaption && (
                        <div className="px-3.5 py-2 text-[13px] leading-relaxed whitespace-pre-wrap">
                          {m.body}
                        </div>
                      )}

                      {m.templateName && (
                        <div className="border-t border-black/5 px-3.5 py-1 text-[10px] font-medium opacity-70">
                          Template: {m.templateName}
                        </div>
                      )}
                    </div>

                    {/* Meta row below bubble: time + real WhatsApp status */}
                    <div className="mt-1 flex items-center gap-1.5 px-1 text-[10.5px] text-[var(--pw-muted)] tabular-nums">
                      {isOutbound && m.senderType === 'ai' && (
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">AI</span>
                      )}
                      {isOutbound && m.senderType === 'human' && (
                        <span className="font-semibold text-amber-600 dark:text-amber-400">Agent</span>
                      )}
                      <span>{timeStr}</span>

                      {isOutbound && m.status === 'pending' && (
                        <Clock className="h-3 w-3 text-[var(--pw-muted)]" />
                      )}
                      {isOutbound && m.status === 'sent' && (
                        <Check className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      {isOutbound && m.status === 'delivered' && (
                        <CheckCheck className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      {isOutbound && m.status === 'read' && (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-sky-500">
                          <CheckCheck className="h-3.5 w-3.5" /> Read
                        </span>
                      )}
                      {isOutbound && m.status === 'failed' && (
                        <span
                          title={m.error || 'Delivery failed'}
                          className="inline-flex items-center gap-0.5 font-semibold text-rose-500"
                        >
                          <AlertCircle className="h-3.5 w-3.5" /> Failed
                        </span>
                      )}
                      {isOutbound && m.status === 'sandbox' && (
                        <span className="font-semibold text-violet-500">Sandbox</span>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={threadEndRef} />
            </div>

            {/* 24-Hour Session Expired Banner (Meta Cloud API) */}
            {isCloudApi && sessionInfo.expired && (
              <div className="flex items-center justify-center gap-2 border-t border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong>Session expired</strong> (24h+) — Free-form reply will fail.{' '}
                  <button
                    type="button"
                    onClick={openTemplateModal}
                    className="font-bold underline hover:opacity-80"
                  >
                    Click here
                  </button>{' '}
                  to send a Meta-approved template to continue.
                </span>
              </div>
            )}

            {/* Pending Attachment Preview */}
            {attachment && (
              <div className="flex items-center gap-3 border-t border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] px-4 py-2">
                {attachment.mediaType === 'image' ? (
                  <img src={attachment.url} alt="" className="h-10 w-10 rounded-lg object-cover" />
                ) : attachment.mediaType === 'video' ? (
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-200 text-slate-700">
                    <Film className="h-5 w-5" />
                  </div>
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-100 text-red-600">
                    <FileText className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-[var(--pw-ink)]">{attachment.fileName}</div>
                  <div className="text-[10px] uppercase text-[var(--pw-muted)]">{attachment.mediaType}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="rounded-full p-1 text-[var(--pw-muted)] hover:bg-[var(--pw-border)] hover:text-[var(--pw-ink)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={sendReply}
              className="flex items-center gap-2 border-t border-[var(--pw-border)] bg-[var(--pw-surface)] p-3"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
                className="hidden"
                onChange={handleFileSelect}
              />
              <button
                type="button"
                title="Attach Image, Video, Audio, or PDF"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] text-[var(--pw-ink-secondary)] transition hover:border-[var(--pw-accent)] hover:text-[var(--pw-accent)] disabled:opacity-50"
              >
                {uploading ? <Clock className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
              </button>

              {isCloudApi && (
                <button
                  type="button"
                  title="Send Approved Meta Template"
                  onClick={openTemplateModal}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] text-[var(--pw-ink-secondary)] transition hover:border-[var(--pw-accent)] hover:text-[var(--pw-accent)]"
                >
                  <LayoutTemplate className="h-4 w-4" />
                </button>
              )}

              <input
                className="input flex-1"
                placeholder={attachment ? 'Add a caption (optional)...' : 'Type a message (automatically pauses AI)...'}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />

              <button
                type="submit"
                disabled={sending || (!reply.trim() && !attachment)}
                className="btn-primary h-10 px-5"
              >
                <Send className="h-4 w-4" /> Send
              </button>
            </form>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <img src="/brand-logo.svg" alt="Pulse WhatsApp" className="mb-4 h-12 w-12 rounded-2xl shadow-sm" />
            <div className="text-sm font-bold text-[var(--pw-ink)]">Select a conversation</div>
            <div className="mt-1 max-w-xs text-xs text-[var(--pw-muted)]">
              View real-time WhatsApp chats, images, videos & PDFs, delivery statuses, or take over from AI anytime.
            </div>
          </div>
        )}
      </div>

      {/* Image Lightbox Modal */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxUrl}
            alt="Preview"
            className="max-h-[90vh] max-w-[90vw] rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          <a
            href={lightboxUrl}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-slate-900 shadow-lg hover:bg-slate-100"
          >
            <Download className="h-3.5 w-3.5" /> Open / Download
          </a>
        </div>
      )}

      {/* Send Meta Template Modal */}
      {templateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={sendTemplate}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--pw-border)] bg-[var(--pw-surface)] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon className="hidden" />
                <LayoutTemplate className="h-4 w-4 text-[var(--pw-accent)]" />
                <h3 className="text-sm font-bold text-[var(--pw-ink)]">Send Meta-Approved Template</h3>
              </div>
              <button
                type="button"
                onClick={() => setTemplateModalOpen(false)}
                className="rounded-lg p-1 text-[var(--pw-muted)] hover:bg-[var(--pw-surface-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="label">Template Name</label>
              <input
                className="input font-mono text-xs"
                placeholder="order_reminder"
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="label">Language Code</label>
              <input
                className="input font-mono text-xs"
                placeholder="en"
                value={tplLang}
                onChange={(e) => setTplLang(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="label">Variables (comma-separated, matches {'{{1}}'}, {'{{2}}'}...)</label>
              <input
                className="input text-xs"
                placeholder="Rahul, PLIX, Starter Plan, INR 900"
                value={tplParams}
                onChange={(e) => setTplParams(e.target.value)}
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setTemplateModalOpen(false)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={sendingTemplate} className="btn-primary">
                <Send className="h-3.5 w-3.5" /> {sendingTemplate ? 'Sending...' : 'Send Template'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
