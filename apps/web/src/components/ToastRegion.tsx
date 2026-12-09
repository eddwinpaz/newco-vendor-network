import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  tone: 'success' | 'error' | 'info';
  title: string;
  detail?: string;
}

export function ToastRegion({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed top-20 right-4 z-50 flex w-full max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const styles =
          toast.tone === 'success'
            ? {
                bg: '#ffffff',
                border: 'var(--accent-teal-border)',
                iconColor: 'var(--accent-teal)',
                Icon: CheckCircle2,
              }
            : toast.tone === 'error'
              ? {
                  bg: 'var(--danger-soft)',
                  border: 'var(--danger-border)',
                  iconColor: 'var(--danger-ink)',
                  Icon: AlertCircle,
                }
              : {
                  bg: '#ffffff',
                  border: 'var(--border-strong)',
                  iconColor: 'var(--ink-primary)',
                  Icon: Info,
                };

        return (
          <div
            key={toast.id}
            role="status"
            className="panel-enter pointer-events-auto flex items-start gap-2.5 rounded-xl border p-3.5"
            style={{
              backgroundColor: styles.bg,
              borderColor: styles.border,
              boxShadow: 'var(--shadow-elevated)',
            }}
          >
            <styles.Icon
              className="mt-0.5 h-4 w-4 shrink-0"
              style={{ color: styles.iconColor }}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 text-xs">
              <div className="font-semibold text-[#12263a]">{toast.title}</div>
              {toast.detail && (
                <p className="mt-0.5 text-[#506274]">{toast.detail}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded p-1 text-[#6f7f8f] hover:bg-black/5"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
