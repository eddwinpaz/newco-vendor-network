import type { ApprovalGateResult } from '@newco/shared';
import { CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';

export function PolicyChecklist({ gate }: { gate: ApprovalGateResult }) {
  return (
    <section
      aria-label="Harbor Island Approval Policy Checklist"
      className="rounded-xl border bg-white p-4"
      style={{
        borderColor: gate.eligible ? 'var(--accent-teal-border)' : 'var(--border-hairline)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4ddd0] pb-3">
        <div>
          <h3 className="text-sm font-semibold text-[#12263a]">
            Harbor Island Approval Policy Gate
          </h3>
          <p className="text-xs text-[#506274]">
            Evaluated deterministically against{' '}
            <span className="font-mono-code font-medium text-[#12263a]">
              as_of_date = {gate.asOfDate}
            </span>
          </p>
        </div>
        <span
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold"
          style={{
            backgroundColor: gate.eligible
              ? 'var(--accent-teal-soft)'
              : 'var(--danger-soft)',
            borderColor: gate.eligible
              ? 'var(--accent-teal-border)'
              : 'var(--danger-border)',
            color: gate.eligible ? 'var(--accent-teal)' : 'var(--danger-ink)',
          }}
        >
          {gate.eligible ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Ready for Staff Approval
            </>
          ) : (
            <>
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              {gate.blockers.length} Blocker{gate.blockers.length === 1 ? '' : 's'}
            </>
          )}
        </span>
      </div>

      <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {gate.rules.map((rule) => (
          <li
            key={rule.key}
            className="flex items-start gap-2.5 rounded-lg border px-3 py-2 text-xs"
            style={{
              backgroundColor: rule.passed ? '#f9fcfb' : 'var(--danger-soft)',
              borderColor: rule.passed ? '#d6ece6' : 'var(--danger-border)',
            }}
          >
            {rule.passed ? (
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-[#0e6659]"
                aria-hidden="true"
              />
            ) : (
              <XCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#b42318]"
                aria-hidden="true"
              />
            )}
            <div className="min-w-0">
              <div className="font-semibold text-[#12263a]">{rule.label}</div>
              <div className="mt-0.5 text-[#506274]">{rule.detail}</div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
