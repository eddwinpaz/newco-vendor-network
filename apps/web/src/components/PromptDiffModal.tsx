import type { AiRunRecord } from '@newco/shared';
import { ArrowRight, Play, ShieldAlert, Sparkles, X } from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus.js';
import { formatPricingHeadline } from '../utils/format.js';
import { ExecutionModePill } from './ProvenanceBadge.js';

export function PromptDiffModal({
  open,
  runs,
  busyVersion,
  onRunVersion,
  onClose,
}: {
  open: boolean;
  runs: AiRunRecord[];
  busyVersion: 'v1' | 'v2' | null;
  onRunVersion: (version: 'v1' | 'v2', applyToDraft: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const dialogRef = useDialogFocus(open, onClose);

  if (!open) return null;

  const latestV1 = runs.find((r) => r.promptVersion === 'v1' && r.status === 'succeeded');
  const latestV2 = runs.find((r) => r.promptVersion === 'v2' && r.status === 'succeeded');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#12263a]/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Prompt v1 vs v2 Before and After Comparison"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="panel-enter flex max-h-[88vh] w-full max-w-4xl flex-col rounded-2xl border border-[#e4ddd0] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#e4ddd0] px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#0e6659]" aria-hidden="true" />
              <h2 className="font-editorial text-xl font-medium text-[#12263a]">
                Demonstrated Prompt Improvement: v1 Baseline vs v2 Hardened
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#506274]">
              Run both prompt versions on the exact same stored packet to inspect
              before/after conflict detection, narrow tool usage, and pricing qualifier fidelity.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile rounded-lg border border-[#e4ddd0] p-1.5 text-[#4a5d6e] hover:bg-[#f6f3ec]"
            aria-label="Close comparison dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-6 md:grid-cols-2">
          {/* v1 Column */}
          <div className="flex flex-col rounded-xl border border-[#e4ddd0] bg-[#faf8f4] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-code text-xs font-bold uppercase tracking-wider text-[#8f4707]">
                Before · Prompt v1 (Baseline)
              </span>
              <button
                type="button"
                disabled={busyVersion !== null}
                onClick={() => onRunVersion('v1', false)}
                className="btn-tactile inline-flex items-center gap-1 rounded-md border border-[#cfc6b5] bg-white px-2.5 py-1 text-xs font-semibold text-[#12263a] hover:bg-[#f6f3ec] disabled:opacity-50"
              >
                <Play className="h-3 w-3" aria-hidden="true" />
                {busyVersion === 'v1' ? 'Running...' : 'Run v1'}
              </button>
            </div>
            {latestV1 && latestV1.proposedDraft ? (
              <div className="mt-3 space-y-3 text-xs">
                <ExecutionModePill mode={latestV1.executionMode} promptVersion="v1" compact />
                <div>
                  <div className="font-semibold text-[#12263a]">
                    Tool calls: {latestV1.toolCalls.length}
                  </div>
                </div>
                <div>
                  <div className="font-semibold text-[#12263a]">Pricing Items Extracted:</div>
                  <ul className="mt-1 space-y-1.5">
                    {latestV1.proposedDraft.pricingItems.map((p, idx) => (
                      <li
                        key={idx}
                        className="rounded border border-[#e4ddd0] bg-white p-2"
                      >
                        <div className="font-semibold text-[#12263a]">
                          {p.serviceScope}:{' '}
                          <span className="font-mono-code">
                            {formatPricingHeadline(p)}
                          </span>
                        </div>
                        <div className="text-[#506274]">
                          Qualifiers: {p.qualifiers || '(none preserved)'}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="font-semibold text-[#12263a]">
                    Flags Raised ({latestV1.proposedDraft.flags.length}):
                  </div>
                  {latestV1.proposedDraft.flags.length === 0 ? (
                    <p className="mt-1 rounded border border-dashed border-[#e5bd73] bg-[#fef6e4] p-2 text-[#8f4707]">
                      No conflict or expiry flags surfaced in v1 baseline.
                    </p>
                  ) : (
                    <ul className="mt-1 space-y-1.5">
                      {latestV1.proposedDraft.flags.map((f, idx) => (
                        <li
                          key={idx}
                          className="rounded border border-[#e4ddd0] bg-white p-2"
                        >
                          <span className="font-mono-code font-semibold">
                            [{f.severity}] {f.code}
                          </span>
                          <p className="mt-0.5 text-[#506274]">{f.message}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <p className="mt-6 text-center text-xs text-[#6f7f8f]">
                Click <strong>Run v1</strong> to generate a baseline run on this packet.
              </p>
            )}
          </div>

          {/* v2 Column */}
          <div className="flex flex-col rounded-xl border border-[#a7d7cd] bg-[#f4fbf9] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-code text-xs font-bold uppercase tracking-wider text-[#0e6659]">
                After · Prompt v2 (Hardened)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busyVersion !== null}
                  onClick={() => onRunVersion('v2', true)}
                  className="btn-tactile inline-flex items-center gap-1 rounded-md bg-[#0e6659] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#0a4f45] disabled:opacity-50"
                >
                  <Play className="h-3 w-3" aria-hidden="true" />
                  {busyVersion === 'v2' ? 'Running...' : 'Run v2 & Apply Draft'}
                </button>
              </div>
            </div>
            {latestV2 && latestV2.proposedDraft ? (
              <div className="mt-3 space-y-3 text-xs">
                <ExecutionModePill mode={latestV2.executionMode} promptVersion="v2" compact />
                <div>
                  <div className="font-semibold text-[#12263a]">
                    Tool calls: {latestV2.toolCalls.length} (
                    {latestV2.toolCalls.map((t) => t.toolName).join(', ') || 'none'})
                  </div>
                </div>
                <div>
                  <div className="font-semibold text-[#12263a]">Pricing Items Extracted:</div>
                  <ul className="mt-1 space-y-1.5">
                    {latestV2.proposedDraft.pricingItems.map((p, idx) => (
                      <li
                        key={idx}
                        className="rounded border border-[#a7d7cd] bg-white p-2"
                      >
                        <div className="font-semibold text-[#12263a]">
                          {p.serviceScope}:{' '}
                          <span className="font-mono-code">
                            {formatPricingHeadline(p)}
                          </span>
                        </div>
                        <div className="text-[#0e6659]">
                          Qualifiers: {p.qualifiers || '(none)'}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="font-semibold text-[#12263a]">
                    Flags Raised ({latestV2.proposedDraft.flags.length}):
                  </div>
                  <ul className="mt-1 space-y-1.5">
                    {latestV2.proposedDraft.flags.map((f, idx) => (
                      <li
                        key={idx}
                        className="rounded border p-2"
                        style={{
                          backgroundColor:
                            f.severity === 'conflict' ? 'var(--danger-soft)' : '#ffffff',
                          borderColor:
                            f.severity === 'conflict'
                              ? 'var(--danger-border)'
                              : '#a7d7cd',
                        }}
                      >
                        <div className="flex items-center gap-1 font-mono-code font-semibold text-[#12263a]">
                          {f.severity === 'conflict' && (
                            <ShieldAlert
                              className="h-3.5 w-3.5 text-[#b42318]"
                              aria-hidden="true"
                            />
                          )}
                          [{f.severity}] {f.code}
                        </div>
                        <p className="mt-0.5 text-[#4a5d6e]">{f.message}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <p className="mt-6 text-center text-xs text-[#506274]">
                Click <strong>Run v2 & Apply Draft</strong> to compare the improved prompt on
                this exact packet.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e4ddd0] bg-[#faf8f4] px-6 py-3 text-xs text-[#506274]">
          <div className="flex items-center gap-2">
            <ArrowRight className="h-3.5 w-3.5 text-[#0e6659]" aria-hidden="true" />
            <span>
              <strong>Why v2 helps:</strong> mandates tool-verified expiry math, cross-checks
              self-attestations against dated COI records, and preserves range + walkthrough qualifiers.
            </span>
          </div>
          <span className="italic">
            Unproven: generalization to multi-page scanned PDFs or unseen phrasing.
          </span>
        </div>
      </div>
    </div>
  );
}
