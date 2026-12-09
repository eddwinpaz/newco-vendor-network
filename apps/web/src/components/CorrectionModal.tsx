import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus.js';

export interface CorrectionDraftTarget {
  fieldPath: string;
  fieldLabel: string;
  originalSuggestion: unknown;
  correctedValue: unknown;
  sourceQuote: string;
}

export function CorrectionModal({
  target,
  submitting,
  onClose,
  onSubmit,
}: {
  target: CorrectionDraftTarget | null;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    fieldPath: string;
    originalSuggestion: unknown;
    correctedValue: unknown;
    sourceQuote: string;
    reason: string;
  }) => Promise<void>;
}) {
  const [correctedText, setCorrectedText] = useState('');
  const [sourceQuote, setSourceQuote] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setCorrectedText(
      typeof target.correctedValue === 'string'
        ? target.correctedValue
        : JSON.stringify(target.correctedValue, null, 2),
    );
    setSourceQuote(target.sourceQuote || '');
    setReason('');
    setError(null);
  }, [target]);

  const dialogRef = useDialogFocus(Boolean(target), onClose);

  if (!target) return null;

  const originalDisplay =
    typeof target.originalSuggestion === 'string'
      ? target.originalSuggestion
      : JSON.stringify(target.originalSuggestion, null, 2);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    if (reason.trim().length < 3) {
      setError('Please describe why the AI suggestion was corrected.');
      return;
    }
    if (!sourceQuote.trim()) {
      setError('Please include the supporting source quote from the vendor packet.');
      return;
    }

    let parsedCorrected: unknown = correctedText;
    if (typeof target.correctedValue !== 'string') {
      try {
        parsedCorrected = JSON.parse(correctedText);
      } catch {
        parsedCorrected = correctedText;
      }
    }

    setError(null);
    await onSubmit({
      fieldPath: target.fieldPath,
      originalSuggestion: target.originalSuggestion,
      correctedValue: parsedCorrected,
      sourceQuote: sourceQuote.trim(),
      reason: reason.trim(),
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#12263a]/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Log Reviewer Correction"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="panel-enter w-full max-w-xl rounded-2xl border border-[#e4ddd0] bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-editorial text-xl font-medium text-[#12263a]">
              Log Verified Reviewer Correction
            </h2>
            <p className="mt-0.5 text-xs text-[#506274]">
              Records original AI suggestion, corrected canonical value, packet source,
              reason, and reviewer/timestamp for prompt versioning (no silent retraining).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile rounded-lg border border-[#e4ddd0] p-1.5 text-[#4a5d6e] hover:bg-[#f6f3ec]"
            aria-label="Close correction modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="rounded-lg border border-[#e4ddd0] bg-[#faf8f4] p-3">
            <div className="font-mono-code text-[11px] font-semibold uppercase tracking-wider text-[#6f7f8f]">
              Field: {target.fieldLabel} ({target.fieldPath})
            </div>
            <div className="mt-1.5 text-xs font-medium text-[#8f4707]">
              Original AI Suggestion:
            </div>
            <pre className="mt-1 max-h-28 overflow-auto rounded bg-white p-2 font-mono-code text-xs text-[#12263a]">
              {originalDisplay}
            </pre>
          </div>

          <div>
            <label
              htmlFor="corr-value"
              className="block text-xs font-semibold text-[#12263a]"
            >
              Corrected Canonical Value
            </label>
            <textarea
              id="corr-value"
              rows={3}
              value={correctedText}
              onChange={(e) => setCorrectedText(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 font-mono-code text-xs text-[#12263a]"
              required
            />
          </div>

          <div>
            <label
              htmlFor="corr-source"
              className="block text-xs font-semibold text-[#12263a]"
            >
              Supporting Verbatim Source Quote
            </label>
            <input
              id="corr-source"
              type="text"
              value={sourceQuote}
              onChange={(e) => setSourceQuote(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 text-xs text-[#12263a]"
              placeholder="Paste exact snippet from raw vendor packet"
              required
            />
          </div>

          <div>
            <label
              htmlFor="corr-reason"
              className="block text-xs font-semibold text-[#12263a]"
            >
              Reason for Correction
            </label>
            <textarea
              id="corr-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 text-xs text-[#12263a]"
              placeholder="e.g., v1 dropped the walkthrough qualifier and missed the expired COI vs 'fully insured' contradiction."
              required
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[#fecdca] bg-[#fef3f2] px-3 py-2 text-xs text-[#b42318]"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile rounded-lg border border-[#cfc6b5] bg-white px-4 py-2 text-xs font-semibold text-[#12263a] hover:bg-[#f6f3ec]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-tactile rounded-lg bg-[#3730a3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#312e81] disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Correction Record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
