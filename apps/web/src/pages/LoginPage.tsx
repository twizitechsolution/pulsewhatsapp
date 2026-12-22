import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCheck, Lock, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left WhatsApp Brand Hero Panel */}
      <div
        className="relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:col-span-7 lg:flex"
        style={{
          background: 'linear-gradient(145deg, #075E54 0%, #0b4f47 45%, #0b141a 100%)',
        }}
      >
        {/* Subtle decorative emerald glow orbs */}
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#25D366]/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-12 h-72 w-72 rounded-full bg-[#128C7E]/25 blur-3xl" />

        <div className="relative z-10">
          <BrandLogo size="lg" inverted />
        </div>

        <div className="relative z-10 my-auto max-w-xl space-y-7 py-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#25D366]/35 bg-[#25D366]/15 px-3.5 py-1.5 text-[11px] font-bold tracking-wide text-[#7ef3aa]">
            <Sparkles className="h-3.5 w-3.5" />
            Automated WhatsApp Revenue Recovery
          </div>

          <h1 className="text-[40px] font-extrabold leading-[1.12] tracking-tight text-white">
            Recover lost carts right where customers already chat.
          </h1>

          <p className="max-w-lg text-[15px] leading-relaxed text-emerald-50/75">
            Connect every store to one secure WhatsApp hub. Send smart reminders, answer replies
            instantly with AI in English, Hindi &amp; Hinglish, and let your team jump in anytime.
          </p>

          {/* Floating live WhatsApp preview glass card */}
          <div className="max-w-md rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md shadow-2xl">
            <div className="mb-3 flex items-center justify-between text-[11px] text-emerald-100/80">
              <span className="flex items-center gap-1.5 font-semibold">
                <span className="h-2 w-2 rounded-full bg-[#25D366] animate-pulse" />
                Live recovery flow
              </span>
              <span className="font-mono text-[10px]">+91 98••• ••210</span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-[#005c4b] px-3.5 py-2.5 text-white shadow">
                Hi Aarav! Your <strong>Cotton Kurta (₹1,499)</strong> is still saved in your cart. Ready to complete checkout?
                <div className="mt-1 flex items-center justify-end gap-1 text-[9.5px] text-emerald-200/80">
                  <span>10:14 AM</span>
                  <CheckCheck className="h-3 w-3 text-[#53bdeb]" />
                </div>
              </div>
              <div className="max-w-[78%] rounded-2xl rounded-tl-sm bg-white px-3.5 py-2 text-[#111b21] shadow">
                Yes! Is COD available for Mumbai?
              </div>
              <div className="flex items-center gap-2 pt-1 text-[11px] font-semibold text-[#7ef3aa]">
                <TrendingUp className="h-3.5 w-3.5" />
                AI replied in 0.9s · Order recovered ₹1,499
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-emerald-100/60">
          <span>© {new Date().getFullYear()} Pulse WhatsApp</span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[#25D366]" />
            AES-256 Encrypted · Consent-First
          </span>
        </div>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="flex flex-col items-center justify-center bg-[var(--pw-bg)] p-6 sm:p-10 lg:col-span-5">
        <div className="mb-8 lg:hidden">
          <BrandLogo size="lg" />
        </div>

        <div className="w-full max-w-md rounded-2xl border border-[var(--pw-border)] bg-[var(--pw-surface)] p-8 shadow-xl shadow-black/5">
          <div className="mb-6">
            <h2 className="text-2xl font-extrabold tracking-tight text-[var(--pw-ink)]">
              Sign in
            </h2>
            <p className="mt-1.5 text-xs text-[var(--pw-muted)]">
              Access your Pulse WhatsApp workspace to manage sites, accounts &amp; live chats.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-[var(--pw-danger-soft)] px-3.5 py-2.5 text-xs font-medium text-[var(--pw-danger)]">
                {error}
              </div>
            )}

            <div>
              <label className="label">Email address</label>
              <input
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@yourdomain.com"
                autoComplete="email"
                required
                autoFocus
              />
            </div>

            <div>
              <label className="label">Password</label>
              <input
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-3 text-sm font-bold"
            >
              <span>{submitting ? 'Signing in...' : 'Sign in to Pulse WhatsApp'}</span>
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-center gap-2 border-t border-[var(--pw-border)] pt-4 text-[11px] text-[var(--pw-muted)]">
            <Lock className="h-3.5 w-3.5 text-[#128C7E]" />
            <span>Protected by JWT Auth, RBAC &amp; Rate Limiting</span>
          </div>
        </div>
      </div>
    </div>
  );
}
