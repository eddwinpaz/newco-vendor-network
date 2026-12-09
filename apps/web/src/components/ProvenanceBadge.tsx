import type { ExecutionMode, VendorStatus } from '@newco/shared';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  Edit3,
  ShieldAlert,
  XCircle,
} from 'lucide-react';

export function ExecutionModePill({
  mode,
  promptVersion,
  compact = false,
}: {
  mode: ExecutionMode;
  promptVersion?: string;
  compact?: boolean;
}) {
  const isLive = mode === 'live_model';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-mono-code text-[11px] font-medium ${
        compact ? 'px-2 py-0.5' : 'px-2.5 py-1'
      }`}
      style={{
        backgroundColor: isLive ? 'var(--accent-teal-soft)' : 'var(--ai-amber-soft)',
        borderColor: isLive ? 'var(--accent-teal-border)' : 'var(--ai-amber-border)',
        color: isLive ? 'var(--accent-teal)' : 'var(--ai-amber-ink)',
      }}
      title={
        isLive
          ? 'Backed by live Google Gemini model with tool calling'
          : 'Deterministic local fixture simulation (no external API key required)'
      }
    >
      {isLive ? <Cpu className="h-3 w-3" /> : <Bot className="h-3 w-3" />}
      <span>{isLive ? 'Live Gemini' : 'Simulated Fixture'}</span>
      {promptVersion && (
        <span className="opacity-75">· {promptVersion}</span>
      )}
    </span>
  );
}

export function VendorStatusBadge({ status }: { status: VendorStatus }) {
  const config: Record<
    VendorStatus,
    { label: string; bg: string; border: string; ink: string; Icon: typeof Clock }
  > = {
    draft: {
      label: 'Draft',
      bg: '#f3f1ec',
      border: '#d6cfc2',
      ink: '#4a5d6e',
      Icon: Clock,
    },
    in_review: {
      label: 'In Staff Review',
      bg: 'var(--ai-amber-soft)',
      border: 'var(--ai-amber-border)',
      ink: 'var(--ai-amber-ink)',
      Icon: AlertTriangle,
    },
    approved: {
      label: 'Approved',
      bg: 'var(--accent-teal-soft)',
      border: 'var(--accent-teal-border)',
      ink: 'var(--accent-teal)',
      Icon: CheckCircle2,
    },
    rejected: {
      label: 'Rejected',
      bg: 'var(--danger-soft)',
      border: 'var(--danger-border)',
      ink: 'var(--danger-ink)',
      Icon: XCircle,
    },
  };

  const c = config[status];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold"
      style={{ backgroundColor: c.bg, borderColor: c.border, color: c.ink }}
    >
      <c.Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {c.label}
    </span>
  );
}

export function ProvenanceTag({
  kind,
  label,
}: {
  kind: 'ai_draft' | 'staff_verified' | 'staff_corrected' | 'conflict';
  label?: string;
}) {
  if (kind === 'ai_draft') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded border border-dashed px-1.5 py-0.5 text-[11px] font-medium"
        style={{
          backgroundColor: 'var(--ai-amber-soft)',
          borderColor: 'var(--ai-amber-border)',
          color: 'var(--ai-amber-ink)',
        }}
      >
        <Bot className="h-3 w-3" aria-hidden="true" />
        {label ?? 'AI Draft · Unverified'}
      </span>
    );
  }
  if (kind === 'staff_verified') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold"
        style={{
          backgroundColor: 'var(--accent-teal-soft)',
          borderColor: 'var(--accent-teal-border)',
          color: 'var(--accent-teal)',
        }}
      >
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        {label ?? 'Staff Verified'}
      </span>
    );
  }
  if (kind === 'staff_corrected') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold"
        style={{
          backgroundColor: 'var(--correction-soft)',
          borderColor: 'var(--correction-border)',
          color: 'var(--correction-ink)',
        }}
      >
        <Edit3 className="h-3 w-3" aria-hidden="true" />
        {label ?? 'Staff Corrected'}
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold"
      style={{
        backgroundColor: 'var(--danger-soft)',
        borderColor: 'var(--danger-border)',
        color: 'var(--danger-ink)',
      }}
    >
      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
      {label ?? 'Conflict'}
    </span>
  );
}
