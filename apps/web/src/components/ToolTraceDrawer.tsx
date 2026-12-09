import type { AiRunRecord } from '@newco/shared';
import { Clock, Wrench, X } from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus.js';
import { formatShortDateTime } from '../utils/format.js';
import { ExecutionModePill } from './ProvenanceBadge.js';

export function ToolTraceDrawer({
  open,
  runs,
  onClose,
}: {
  open: boolean;
  runs: AiRunRecord[];
  onClose: () => void;
}) {
  const dialogRef = useDialogFocus(open, onClose);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#12263a]/35 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="AI Model and Tool Execution Trace"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="drawer-enter flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e4ddd0] px-6 py-4">
          <div>
            <h2 className="font-editorial text-xl font-medium text-[#12263a]">
              AI Model & Narrow Tool Trace
            </h2>
            <p className="text-xs text-[#506274]">
              Complete persisted audit trail of prompt versions, execution modes, and{' '}
              <code className="font-mono-code">check_policy_and_credentials</code> calls.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile rounded-lg border border-[#e4ddd0] p-2 text-[#4a5d6e] hover:bg-[#f6f3ec]"
            aria-label="Close tool trace drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {runs.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#cfc6b5] p-6 text-center text-sm text-[#506274]">
              No AI extraction runs recorded for this vendor yet (manual entry only).
            </p>
          ) : (
            runs.map((run) => (
              <article
                key={run.id}
                className="rounded-xl border border-[#e4ddd0] bg-[#faf8f4] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <ExecutionModePill
                      mode={run.executionMode}
                      promptVersion={run.promptVersion}
                    />
                    <span
                      className="rounded-full px-2 py-0.5 font-mono-code text-[11px] font-semibold"
                      style={{
                        backgroundColor:
                          run.status === 'succeeded'
                            ? 'var(--accent-teal-soft)'
                            : 'var(--danger-soft)',
                        color:
                          run.status === 'succeeded'
                            ? 'var(--accent-teal)'
                            : 'var(--danger-ink)',
                      }}
                    >
                      {run.status.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono-code text-[11px] text-[#6f7f8f]">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    <span>{run.durationMs}ms</span>
                    <span>·</span>
                    <span>{formatShortDateTime(run.createdAt)}</span>
                  </div>
                </div>

                <div className="mt-2 font-mono-code text-xs text-[#4a5d6e]">
                  Model: <span className="font-semibold text-[#12263a]">{run.modelName}</span>{' '}
                  · Run ID: {run.id}
                </div>

                {run.errorMessage && (
                  <div className="mt-3 rounded-lg border border-[#fecdca] bg-[#fef3f2] p-3 text-xs text-[#b42318]">
                    {run.errorMessage}
                  </div>
                )}

                <div className="mt-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#12263a]">
                    <Wrench className="h-3.5 w-3.5 text-[#0e6659]" aria-hidden="true" />
                    Narrow Tool Invocations ({run.toolCalls.length})
                  </div>
                  {run.toolCalls.length === 0 ? (
                    <p className="text-xs italic text-[#6f7f8f]">
                      No tool calls invoked during this run.
                    </p>
                  ) : (
                    run.toolCalls.map((call, idx) => (
                      <div
                        key={`${run.id}-tool-${idx}`}
                        className="rounded-lg border border-[#e4ddd0] bg-white p-3"
                      >
                        <div className="flex items-center justify-between font-mono-code text-xs">
                          <span className="font-semibold text-[#0e6659]">
                            {call.toolName}()
                          </span>
                          <span className="text-[#6f7f8f]">{call.durationMs}ms</span>
                        </div>
                        <div className="mt-2 grid grid-cols-1 gap-2 md:grid-cols-2">
                          <div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6f7f8f]">
                              Arguments
                            </div>
                            <pre className="mt-1 overflow-x-auto rounded bg-[#f6f3ec] p-2 font-mono-code text-[11px] text-[#12263a]">
                              {JSON.stringify(call.arguments, null, 2)}
                            </pre>
                          </div>
                          <div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6f7f8f]">
                              Deterministic Tool Result
                            </div>
                            <pre className="mt-1 overflow-x-auto rounded bg-[#f6f3ec] p-2 font-mono-code text-[11px] text-[#12263a]">
                              {JSON.stringify(call.result, null, 2)}
                            </pre>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
