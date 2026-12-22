import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

type ToastTone = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

interface ToastContextValue {
  toast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, tone: ToastTone = 'success') => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev.slice(-3), { id, tone, message }]);
    setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  const dismiss = (id: number) => setItems((prev) => prev.filter((item) => item.id !== id));

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5">
        {items.map((item) => {
          const icon =
            item.tone === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--pw-success)]" />
            ) : item.tone === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-[var(--pw-danger)]" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-[var(--pw-info)]" />
            );
          return (
            <div
              key={item.id}
              className="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-xl border border-[var(--pw-border)] bg-[var(--pw-surface)] px-4 py-3 text-xs font-medium text-[var(--pw-ink)] shadow-lg"
            >
              {icon}
              <span className="flex-1">{item.message}</span>
              <button
                onClick={() => dismiss(item.id)}
                className="text-[var(--pw-muted)] hover:text-[var(--pw-ink)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      toast: (_msg: string, _tone?: ToastTone) => {},
    };
  }
  return ctx;
}
