import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, FileText, Save, Sparkles, Upload } from 'lucide-react';
import { apiFetch } from '../api/client';
import { useToast } from '../components/ToastProvider';

export function BrandKnowledgePage() {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [sites, setSites] = useState<any[]>([]);
  const [siteId, setSiteId] = useState('');
  const [knowledgeBase, setKnowledgeBase] = useState('');
  const [structured, setStructured] = useState({
    brandVoice: '',
    productSummary: '',
    deliveryPolicy: '',
    returnPolicy: '',
    paymentPolicy: '',
    faqContent: '',
  });
  const [showStructured, setShowStructured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);

  const loadSiteIntoState = (s: any) => {
    setKnowledgeBase(s.knowledgeBase || '');
    setStructured({
      brandVoice: s.brandVoice || '',
      productSummary: s.productSummary || '',
      deliveryPolicy: s.deliveryPolicy || '',
      returnPolicy: s.returnPolicy || '',
      paymentPolicy: s.paymentPolicy || '',
      faqContent: s.faqContent || '',
    });
  };

  useEffect(() => {
    apiFetch('/api/v1/sites').then((res) => {
      const list = res.sites || [];
      setSites(list);
      if (list[0]) {
        setSiteId(list[0].id);
        loadSiteIntoState(list[0]);
      }
    });
  }, []);

  const selectSite = (id: string) => {
    setSiteId(id);
    const s = sites.find((x) => x.id === id);
    if (s) loadSiteIntoState(s);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setKnowledgeBase(String(reader.result || ''));
      toast(`Loaded "${file.name}" — click Save or Analyze with AI`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const save = async () => {
    if (!siteId) return;
    setSaving(true);
    try {
      await apiFetch(`/api/v1/sites/${siteId}`, {
        method: 'PATCH',
        body: JSON.stringify({ knowledgeBase, ...structured }),
      });
      setSites((prev) => prev.map((s) => (s.id === siteId ? { ...s, knowledgeBase, ...structured } : s)));
      toast('Knowledge Base saved! AI will use this document on every reply.');
    } catch (err: any) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const analyzeWithAI = async () => {
    if (!siteId) return;
    setAnalyzing(true);
    try {
      const res = await apiFetch(`/api/v1/sites/${siteId}/analyze-knowledge`, {
        method: 'POST',
        body: JSON.stringify({ knowledgeBase }),
      });
      if (res.extracted) {
        setStructured(res.extracted);
        setShowStructured(true);
      }
      setSites((prev) =>
        prev.map((s) => (s.id === siteId ? { ...s, knowledgeBase, ...(res.extracted || {}) } : s))
      );
      toast(`AI auto-structured your Knowledge Base using ${res.model}!`);
    } catch (err: any) {
      toast(err.message, 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const wordCount = knowledgeBase.trim() ? knowledgeBase.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--pw-ink)]">Brand &amp; Knowledge Base</h1>
          <p className="mt-1 text-sm text-[var(--pw-muted)]">
            Paste or upload your entire business guide on one single page — your AI reads it directly and auto-structures it.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select className="input h-9 w-52 py-1.5 text-xs" value={siteId} onChange={(e) => selectSite(e.target.value)}>
            {sites.length === 0 && <option value="">No sites yet</option>}
            {sites.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          <input ref={fileRef} type="file" accept=".md,.txt,.csv,.json" className="hidden" onChange={handleFileUpload} />
          <button type="button" onClick={() => fileRef.current?.click()} className="btn-secondary h-9">
            <Upload className="h-3.5 w-3.5" /> Upload .md / .txt
          </button>

          <button
            type="button"
            onClick={analyzeWithAI}
            disabled={analyzing || !siteId || knowledgeBase.trim().length < 20}
            className="btn-secondary h-9"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--pw-accent)]" />
            {analyzing ? 'Analyzing...' : 'Auto-Structure with AI'}
          </button>

          <button type="button" onClick={save} disabled={saving || !siteId} className="btn-primary h-9 px-5">
            <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--pw-border)] bg-[var(--pw-surface-subtle)] px-5 py-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--pw-ink)]">
            <FileText className="h-4 w-4 text-[var(--pw-accent)]" />
            Master Knowledge Document (Single Page Dump)
          </div>
          <div className="text-[11px] font-medium text-[var(--pw-muted)] tabular-nums">
            {wordCount.toLocaleString('en-IN')} words · {knowledgeBase.length.toLocaleString('en-IN')} chars
          </div>
        </div>

        <textarea
          className="w-full resize-y bg-[var(--pw-surface)] p-5 text-sm leading-relaxed text-[var(--pw-ink)] outline-none placeholder:text-[var(--pw-muted)] font-mono"
          rows={18}
          placeholder={`Paste your entire business knowledge base here (Markdown, plain text, FAQs, pricing, rules, WhatsApp scripts, policies — anything!).\n\nClick "Save" so the AI reads this entire document on every WhatsApp reply.\nOptionally click "Auto-Structure with AI" to automatically organize it into brand voice, products, delivery, returns, payments & FAQs using your connected OpenAI / Claude / Gemini key.`}
          value={knowledgeBase}
          onChange={(e) => setKnowledgeBase(e.target.value)}
        />
      </div>

      {/* Collapsible Auto-Structured Output */}
      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowStructured((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-3.5 text-left transition hover:bg-[var(--pw-surface-subtle)]"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--pw-accent)]" />
            <span className="text-xs font-bold text-[var(--pw-ink)]">
              Auto-Structured Summary (optional — filled automatically by AI)
            </span>
          </div>
          {showStructured ? <ChevronUp className="h-4 w-4 text-[var(--pw-muted)]" /> : <ChevronDown className="h-4 w-4 text-[var(--pw-muted)]" />}
        </button>

        {showStructured && (
          <div className="grid gap-4 border-t border-[var(--pw-border)] p-5 md:grid-cols-2">
            {(
              [
                ['brandVoice', 'Brand Voice & Tone'],
                ['productSummary', 'Products & Plans'],
                ['deliveryPolicy', 'Delivery / Withdrawal Policy'],
                ['returnPolicy', 'Returns / Pending Rules'],
                ['paymentPolicy', 'Payment Policy'],
                ['faqContent', 'FAQs & Objections'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="space-y-1">
                <label className="label">{label}</label>
                <textarea
                  className="input text-xs leading-relaxed"
                  rows={4}
                  value={structured[key]}
                  onChange={(e) => setStructured({ ...structured, [key]: e.target.value })}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
