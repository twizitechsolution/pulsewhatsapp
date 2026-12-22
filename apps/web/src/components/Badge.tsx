export function Badge({
  children,
  variant = 'slate',
  dot = false,
}: {
  children: React.ReactNode;
  variant?: 'emerald' | 'amber' | 'rose' | 'blue' | 'violet' | 'slate';
  dot?: boolean;
}) {
  const styles: Record<string, { box: string; dot: string }> = {
    emerald: {
      box: 'bg-[var(--pw-success-soft)] text-[var(--pw-success)] border-transparent',
      dot: 'bg-[var(--pw-success)]',
    },
    amber: {
      box: 'bg-[var(--pw-warning-soft)] text-[var(--pw-warning)] border-transparent',
      dot: 'bg-[var(--pw-warning)]',
    },
    rose: {
      box: 'bg-[var(--pw-danger-soft)] text-[var(--pw-danger)] border-transparent',
      dot: 'bg-[var(--pw-danger)]',
    },
    blue: {
      box: 'bg-[var(--pw-info-soft)] text-[var(--pw-info)] border-transparent',
      dot: 'bg-[var(--pw-info)]',
    },
    violet: {
      box: 'bg-[var(--pw-violet-soft)] text-[var(--pw-violet)] border-transparent',
      dot: 'bg-[var(--pw-violet)]',
    },
    slate: {
      box: 'bg-[var(--pw-surface-subtle)] text-[var(--pw-ink-secondary)] border-[var(--pw-border)]',
      dot: 'bg-[var(--pw-muted)]',
    },
  };

  const s = styles[variant] || styles.slate;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight ${s.box}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />}
      {children}
    </span>
  );
}
