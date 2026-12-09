import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AiRunRecord,
  DraftCredentialProposal,
  PricingBasis,
  PricingItemInput,
  SessionUser,
  UpdateVendorFieldsRequest,
  VendorDetail,
  VerificationStatus,
} from '@newco/shared';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FileText,
  GitCompareArrows,
  Plus,
  Quote,
  Save,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { MetaResponse } from '../../api/client.js';
import {
  CorrectionModal,
  type CorrectionDraftTarget,
} from '../../components/CorrectionModal.js';
import { PolicyChecklist } from '../../components/PolicyChecklist.js';
import { PromptDiffModal } from '../../components/PromptDiffModal.js';
import {
  ExecutionModePill,
  ProvenanceTag,
  VendorStatusBadge,
} from '../../components/ProvenanceBadge.js';
import { ToolTraceDrawer } from '../../components/ToolTraceDrawer.js';
import {
  computeExpiryClientNote,
  formatApiError,
  formatPricingHeadline,
  formatShortDateTime,
} from '../../utils/format.js';

interface EditablePricingItem extends PricingItemInput {
  minDollarsText: string;
  maxDollarsText: string;
}

function centsToDollarString(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '';
  return String(cents / 100);
}

function toEditablePricingItems(items: VendorDetail['pricingItems']): EditablePricingItem[] {
  return items.map((p) => ({
    id: p.id,
    serviceScope: p.serviceScope,
    pricingBasis: p.pricingBasis,
    amountMinCents: p.amountMinCents,
    amountMaxCents: p.amountMaxCents,
    minDollarsText: centsToDollarString(p.amountMinCents),
    maxDollarsText: centsToDollarString(p.amountMaxCents),
    currency: p.currency,
    minimumTerms: p.minimumTerms,
    additionalFees: p.additionalFees,
    qualifiers: p.qualifiers,
    effectiveDate: p.effectiveDate,
    sourceQuote: p.sourceQuote,
  }));
}

function stripPricingDraftText(items: EditablePricingItem[]): PricingItemInput[] {
  return items.map(({ minDollarsText: _min, maxDollarsText: _max, ...rest }) => rest);
}

function dollarStringToCents(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (Number.isNaN(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100);
}

function HighlightedPacketText({
  text,
  highlightQuote,
}: {
  text: string;
  highlightQuote: string | null;
}) {
  const markRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (highlightQuote && markRef.current) {
      markRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightQuote]);

  if (!highlightQuote || !highlightQuote.trim()) {
    return <p className="whitespace-pre-wrap text-xs leading-6 text-[#12263a]">{text}</p>;
  }

  const idx = text.toLowerCase().indexOf(highlightQuote.trim().toLowerCase());
  if (idx === -1) {
    return <p className="whitespace-pre-wrap text-xs leading-6 text-[#12263a]">{text}</p>;
  }

  const end = idx + highlightQuote.trim().length;
  return (
    <p className="whitespace-pre-wrap text-xs leading-6 text-[#12263a]">
      {text.slice(0, idx)}
      <mark ref={markRef} className="evidence-highlight">
        {text.slice(idx, end)}
      </mark>
      {text.slice(end)}
    </p>
  );
}

export function VendorReviewDesk({
  user,
  meta,
  vendor,
  onBack,
  onSaveFields,
  onVerifyCredential,
  onApprove,
  onReject,
  onLogCorrection,
  onRerunAi,
}: {
  user: SessionUser;
  meta: MetaResponse | null;
  vendor: VendorDetail;
  onBack: () => void;
  onSaveFields: (payload: UpdateVendorFieldsRequest) => Promise<void>;
  onVerifyCredential: (
    credentialId: string,
    status: VerificationStatus,
    note: string | null,
  ) => Promise<void>;
  onApprove: () => Promise<void>;
  onReject: () => Promise<void>;
  onLogCorrection: (payload: {
    aiRunId: string | null;
    fieldPath: string;
    originalSuggestion: unknown;
    correctedValue: unknown;
    sourceQuote: string;
    reason: string;
  }) => Promise<void>;
  onRerunAi: (version: 'v1' | 'v2', applyToDraft: boolean) => Promise<void>;
}) {
  const isStaff = user.role === 'staff';
  const asOfDate = meta?.asOfDate ?? vendor.approvalGate.asOfDate;
  const categories = meta?.policy.service_categories ?? ['HVAC', 'Cleaning', 'Landscaping'];

  const [companyName, setCompanyName] = useState(vendor.companyName ?? '');
  const [contactName, setContactName] = useState(vendor.contactName ?? '');
  const [contactEmail, setContactEmail] = useState(vendor.contactEmail ?? '');
  const [contactPhone, setContactPhone] = useState(vendor.contactPhone ?? '');
  const [preferredLanguage, setPreferredLanguage] = useState(
    vendor.preferredLanguage ?? '',
  );
  const [serviceCategory, setServiceCategory] = useState(vendor.serviceCategory ?? '');
  const [serviceAreasText, setServiceAreasText] = useState(
    vendor.serviceAreas.join(', '),
  );
  const [availabilityRegular, setAvailabilityRegular] = useState(
    vendor.availabilityRegular ?? '',
  );
  const [availabilityEmergency, setAvailabilityEmergency] = useState(
    vendor.availabilityEmergency ?? '',
  );
  const [w9Received, setW9Received] = useState(vendor.w9Received);
  const [agreementAccepted, setAgreementAccepted] = useState(vendor.agreementAccepted);
  const [pricingItems, setPricingItems] = useState<EditablePricingItem[]>(() =>
    toEditablePricingItems(vendor.pricingItems),
  );
  const [credentials, setCredentials] = useState<DraftCredentialProposal[]>(
    vendor.credentials.map((c) => ({
      credentialType: c.credentialType,
      referenceId: c.referenceId,
      claimedInText: c.claimedInText,
      expiresOn: c.expiresOn,
      evidenceSupplied: c.evidenceSupplied,
      sourceQuote: c.sourceQuote,
    })),
  );

  const [isDirty, setIsDirty] = useState(false);
  const syncedRevisionRef = useRef(`${vendor.id}:${vendor.updatedAt}`);
  const [verificationNotes, setVerificationNotes] = useState<Record<string, string>>({});
  const [highlightQuote, setHighlightQuote] = useState<string | null>(null);
  const [traceOpen, setTraceOpen] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const [correctionTarget, setCorrectionTarget] = useState<CorrectionDraftTarget | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [rerunBusy, setRerunBusy] = useState<'v1' | 'v2' | null>(null);
  const [corrBusy, setCorrBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Sync local form only when switching vendors or when canonical fields on server actually changed
  // (so verifying a credential or logging a correction never wipes unrelated unsaved edits).
  useEffect(() => {
    const nextRevision = `${vendor.id}:${vendor.updatedAt}`;
    const switchingVendor = !syncedRevisionRef.current.startsWith(`${vendor.id}:`);
    const canonicalChanged = syncedRevisionRef.current !== nextRevision;

    if (switchingVendor || (canonicalChanged && !isDirty)) {
      syncedRevisionRef.current = nextRevision;
      setCompanyName(vendor.companyName ?? '');
      setContactName(vendor.contactName ?? '');
      setContactEmail(vendor.contactEmail ?? '');
      setContactPhone(vendor.contactPhone ?? '');
      setPreferredLanguage(vendor.preferredLanguage ?? '');
      setServiceCategory(vendor.serviceCategory ?? '');
      setServiceAreasText(vendor.serviceAreas.join(', '));
      setAvailabilityRegular(vendor.availabilityRegular ?? '');
      setAvailabilityEmergency(vendor.availabilityEmergency ?? '');
      setW9Received(vendor.w9Received);
      setAgreementAccepted(vendor.agreementAccepted);
      setPricingItems(toEditablePricingItems(vendor.pricingItems));
      setCredentials(
        vendor.credentials.map((c) => ({
          credentialType: c.credentialType,
          referenceId: c.referenceId,
          claimedInText: c.claimedInText,
          expiresOn: c.expiresOn,
          evidenceSupplied: c.evidenceSupplied,
          sourceQuote: c.sourceQuote,
        })),
      );
      setIsDirty(false);
    }

    const notes: Record<string, string> = {};
    for (const c of vendor.credentials) {
      notes[c.id] = c.verificationNote ?? '';
    }
    setVerificationNotes(notes);
  }, [vendor, isDirty]);

  const latestPacket = vendor.packets[0] ?? null;
  const latestRun: AiRunRecord | null = vendor.aiRuns[0] ?? null;
  const latestSucceededRun = useMemo(
    () => vendor.aiRuns.find((r) => r.status === 'succeeded' && r.proposedDraft) ?? null,
    [vendor.aiRuns],
  );

  const citationsByField = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of latestSucceededRun?.proposedDraft?.citations ?? []) {
      map.set(c.fieldPath, c.quote);
    }
    return map;
  }, [latestSucceededRun]);

  const isLockedForVendor = !isStaff && vendor.status === 'approved';

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setSaving(true);
    try {
      const areas = serviceAreasText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await onSaveFields({
        companyName: companyName.trim() || null,
        contactName: contactName.trim() || null,
        contactEmail: contactEmail.trim() || null,
        contactPhone: contactPhone.trim() || null,
        preferredLanguage: preferredLanguage.trim() || null,
        serviceCategory: serviceCategory.trim() || null,
        serviceAreas: areas,
        availabilityRegular: availabilityRegular.trim() || null,
        availabilityEmergency: availabilityEmergency.trim() || null,
        w9Received,
        agreementAccepted,
        pricingItems: stripPricingDraftText(pricingItems),
        credentials,
        submitForReview: vendor.status === 'draft',
      });
      setIsDirty(false);
    } catch (err) {
      setActionError(formatApiError(err, 'Unable to save changes.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleApproveClick() {
    setActionError(null);
    setDecisionBusy(true);
    try {
      await onApprove();
    } catch (err) {
      setActionError(formatApiError(err, 'Approval blocked.'));
    } finally {
      setDecisionBusy(false);
    }
  }

  async function handleRejectClick() {
    setActionError(null);
    setDecisionBusy(true);
    try {
      await onReject();
    } catch (err) {
      setActionError(formatApiError(err, 'Unable to reject vendor.'));
    } finally {
      setDecisionBusy(false);
    }
  }

  function updatePricingItem(index: number, patch: Partial<EditablePricingItem>) {
    setIsDirty(true);
    setPricingItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const merged = { ...item, ...patch };
        if (merged.pricingBasis === 'quote_required') {
          merged.amountMinCents = null;
          merged.amountMaxCents = null;
          merged.minDollarsText = '';
          merged.maxDollarsText = '';
        }
        return merged;
      }),
    );
  }

  function addPricingItem() {
    setIsDirty(true);
    setPricingItems((prev) => [
      ...prev,
      {
        serviceScope: '',
        pricingBasis: 'per_visit',
        amountMinCents: null,
        amountMaxCents: null,
        minDollarsText: '',
        maxDollarsText: '',
        currency: 'USD',
        minimumTerms: null,
        additionalFees: null,
        qualifiers: null,
        effectiveDate: null,
        sourceQuote: '',
      },
    ]);
  }

  function updateCredential(index: number, patch: Partial<DraftCredentialProposal>) {
    setIsDirty(true);
    setCredentials((prev) =>
      prev.map((cred, i) => (i === index ? { ...cred, ...patch } : cred)),
    );
  }

  function addCredential(type: 'insurance' | 'license') {
    if (credentials.some((c) => c.credentialType === type)) return;
    setIsDirty(true);
    setCredentials((prev) => [
      ...prev,
      {
        credentialType: type,
        referenceId: null,
        claimedInText: null,
        expiresOn: null,
        evidenceSupplied: false,
        sourceQuote: '',
      },
    ]);
  }

  function renderCiteButton(fieldPath: string) {
    const quote = citationsByField.get(fieldPath);
    if (!quote) return null;
    return (
      <button
        type="button"
        onClick={() => setHighlightQuote(quote)}
        className="inline-flex items-center gap-1 rounded border border-[#e5bd73] bg-[#fef6e4] px-1.5 py-0.5 text-[10px] font-medium text-[#8f4707] hover:bg-[#fde8b8]"
        title={`Highlight source: "${quote}"`}
      >
        <Quote className="h-2.5 w-2.5" aria-hidden="true" />
        Cite
      </button>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-[#cfc6b5] bg-white px-3 py-1.5 text-xs font-semibold text-[#12263a] hover:bg-[#f6f3ec]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {isStaff ? 'Back to Queue' : 'Back'}
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-editorial text-2xl font-medium text-[#12263a] sm:text-3xl">
                {vendor.companyName || `Draft Record (${vendor.id})`}
              </h1>
              <VendorStatusBadge status={vendor.status} />
              {latestPacket && (
                <span className="rounded bg-[#efebe2] px-2 py-0.5 font-mono-code text-[11px] font-semibold text-[#4a5d6e]">
                  {latestPacket.packetId}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {latestRun && (
            <ExecutionModePill
              mode={latestRun.executionMode}
              promptVersion={latestRun.promptVersion}
            />
          )}

          <button
            type="button"
            onClick={() => setTraceOpen(true)}
            className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-[#cfc6b5] bg-white px-3 py-1.5 text-xs font-semibold text-[#12263a] hover:bg-[#f6f3ec]"
          >
            <Wrench className="h-3.5 w-3.5 text-[#0e6659]" aria-hidden="true" />
            AI Trace ({vendor.aiRuns.length} run{vendor.aiRuns.length === 1 ? '' : 's'} ·{' '}
            {vendor.aiRuns.reduce((sum, r) => sum + r.toolCalls.length, 0)} tool
            {vendor.aiRuns.reduce((sum, r) => sum + r.toolCalls.length, 0) === 1 ? '' : 's'})
          </button>

          {isStaff && latestPacket && (
            <button
              type="button"
              onClick={() => setDiffOpen(true)}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-[#3730a3]/30 bg-[#eef2ff] px-3 py-1.5 text-xs font-semibold text-[#3730a3] hover:bg-[#e0e7ff]"
            >
              <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
              Compare v1 vs v2
            </button>
          )}
        </div>
      </div>

      {/* Non-blocking AI Failure Fallback Banner */}
      {latestRun && latestRun.status === 'failed' && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-[#e5bd73] bg-[#fef6e4] p-4 text-xs text-[#8f4707]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <div className="font-semibold">
              AI Extraction Failed — Manual Entry & Review Fallback Active
            </div>
            <p className="mt-0.5 leading-relaxed">
              {latestRun.errorMessage ||
                'The AI model could not draft fields for this packet.'}{' '}
              Your raw packet evidence is safely stored on the left; complete or edit fields
              manually on the right and click Save.
            </p>
          </div>
        </div>
      )}

      {/* Split Desk Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT PANE: Immutable Source Packet, AI Flags, Correction History */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:col-span-5">
          {/* Immutable Raw Packet */}
          <section
            aria-label="Original vendor packet evidence"
            className="rounded-2xl border border-[#e4ddd0] bg-white p-5"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#e4ddd0] pb-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#0e6659]" aria-hidden="true" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#12263a]">
                  Immutable Source Evidence
                </h2>
              </div>
              {highlightQuote && (
                <button
                  type="button"
                  onClick={() => setHighlightQuote(null)}
                  className="text-[11px] font-semibold text-[#8f4707] underline"
                >
                  Clear highlight
                </button>
              )}
            </div>

            {latestPacket ? (
              <div className="mt-3 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 font-mono-code text-[11px] text-[#506274]">
                  <span className="rounded bg-[#efebe2] px-1.5 py-0.5 font-semibold text-[#12263a]">
                    {latestPacket.packetId}
                  </span>
                  <span>{latestPacket.sourceType}</span>
                  <span>· {formatShortDateTime(latestPacket.createdAt)}</span>
                </div>
                <div className="max-h-72 overflow-y-auto rounded-xl border border-[#e4ddd0] bg-[#fcfbf8] p-3.5">
                  <HighlightedPacketText
                    text={latestPacket.rawText}
                    highlightQuote={highlightQuote}
                  />
                </div>
                <p className="text-[11px] text-[#6f7f8f]">
                  Click any <strong>Cite</strong> button or quote on the right to highlight
                  the exact verbatim passage above. Treated strictly as untrusted input.
                </p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-[#6f7f8f]">
                No packet submitted yet for this vendor.
              </p>
            )}
          </section>

          {/* AI Flags & Conflicts */}
          {latestSucceededRun?.proposedDraft && (
            <section
              aria-label="AI extraction flags and conflicts"
              className="rounded-2xl border border-[#e4ddd0] bg-white p-5"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#12263a]">
                  AI Flags & Conflicts ({latestSucceededRun.proposedDraft.flags.length})
                </h2>
                <ProvenanceTag
                  kind="ai_draft"
                  label={`Prompt ${latestSucceededRun.promptVersion}`}
                />
              </div>
              <p className="mt-1 text-[11px] text-[#506274]">
                {latestSucceededRun.proposedDraft.summaryNote}
              </p>

              {latestSucceededRun.proposedDraft.flags.length === 0 ? (
                <p className="mt-3 rounded-lg border border-dashed border-[#cfc6b5] bg-[#faf8f4] p-3 text-xs text-[#506274]">
                  No conflicts or missing fields flagged by prompt{' '}
                  <code className="font-mono-code">{latestSucceededRun.promptVersion}</code>.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {latestSucceededRun.proposedDraft.flags.map((flag, idx) => {
                    const isConflict = flag.severity === 'conflict';
                    const isMissing = flag.severity === 'missing';
                    return (
                      <li
                        key={`${flag.code}-${idx}`}
                        className="rounded-xl border p-3 text-xs"
                        style={{
                          backgroundColor: isConflict
                            ? 'var(--danger-soft)'
                            : isMissing
                              ? 'var(--ai-amber-soft)'
                              : '#faf8f4',
                          borderColor: isConflict
                            ? 'var(--danger-border)'
                            : isMissing
                              ? 'var(--ai-amber-border)'
                              : 'var(--border-hairline)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="inline-flex items-center gap-1 font-mono-code text-[11px] font-bold"
                            style={{
                              color: isConflict
                                ? 'var(--danger-ink)'
                                : isMissing
                                  ? 'var(--ai-amber-ink)'
                                  : '#12263a',
                            }}
                          >
                            {isConflict ? (
                              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {flag.code}
                          </span>
                          <span className="font-mono-code text-[10px] uppercase opacity-75">
                            {flag.severity}
                          </span>
                        </div>
                        <p className="mt-1 leading-relaxed text-[#12263a]">
                          {flag.message}
                        </p>
                        {flag.evidenceQuotes.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {flag.evidenceQuotes.map((q, qi) => (
                              <button
                                key={qi}
                                type="button"
                                onClick={() => setHighlightQuote(q)}
                                className="rounded border border-black/10 bg-white/80 px-2 py-0.5 text-left text-[11px] text-[#12263a] hover:bg-white"
                              >
                                “{q}”
                              </button>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* Reviewer Correction Audit Timeline */}
          <section
            aria-label="Reviewer corrections audit log"
            className="rounded-2xl border border-[#e4ddd0] bg-white p-5"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#12263a]">
                Logged Reviewer Corrections ({vendor.corrections.length})
              </h2>
              <ProvenanceTag kind="staff_corrected" label="Audit Trail" />
            </div>

            {vendor.corrections.length === 0 ? (
              <p className="mt-2.5 text-xs text-[#6f7f8f]">
                No reviewer corrections logged yet. Staff can click{' '}
                <strong>Log Correction</strong> on any AI-proposed section to record a
                before/after learning example.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {vendor.corrections.map((corr) => (
                  <li
                    key={corr.id}
                    className="rounded-xl border border-[#c7d2fe] bg-[#eef2ff]/60 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-mono-code text-[11px] font-bold text-[#3730a3]">
                        {corr.fieldPath}
                      </span>
                      <span className="font-mono-code text-[10px] text-[#506274]">
                        {corr.actorName} · {formatShortDateTime(corr.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-[#12263a]">
                      <strong>Reason:</strong> {corr.reason}
                    </p>
                    <div className="mt-1.5 grid grid-cols-1 gap-1.5 font-mono-code text-[11px]">
                      <div className="rounded bg-white/80 px-2 py-1 text-[#8f4707]">
                        Before: {JSON.stringify(corr.originalSuggestion)}
                      </div>
                      <div className="rounded bg-white px-2 py-1 text-[#0e6659]">
                        After: {JSON.stringify(corr.correctedValue)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHighlightQuote(corr.sourceQuote)}
                      className="mt-1.5 text-left text-[11px] text-[#3730a3] underline"
                    >
                      Source: “{corr.sourceQuote}”
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>

        {/* RIGHT PANE: Approval Policy Gate & Editable Canonical Form */}
        <div className="space-y-5 lg:col-span-7">
          {/* 6-Rule Live Approval Policy Checklist */}
          <PolicyChecklist gate={vendor.approvalGate} />

          {/* Staff-Only Approval Decision Controls */}
          {isStaff && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e4ddd0] bg-white p-4">
              <div className="text-xs text-[#506274]">
                <strong className="text-[#12263a]">Staff Authority:</strong> Only
                authenticated NewCo staff can verify credentials and approve vendors.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={decisionBusy}
                  onClick={() => void handleRejectClick()}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[#fecdca] bg-[#fef3f2] px-3.5 py-2 text-xs font-semibold text-[#b42318] hover:bg-[#fee4e2] disabled:opacity-50"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Mark Rejected
                </button>
                <button
                  type="button"
                  disabled={decisionBusy}
                  onClick={() => void handleApproveClick()}
                  className={`btn-tactile inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                    vendor.approvalGate.eligible
                      ? 'bg-[#0e6659] hover:bg-[#0a4f45]'
                      : 'bg-[#8f4707] hover:bg-[#753a05]'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {decisionBusy
                    ? 'Evaluating Policy...'
                    : vendor.approvalGate.eligible
                      ? 'Approve Vendor'
                      : 'Attempt Approve (Policy Blocked)'}
                </button>
              </div>
            </div>
          )}

          {actionError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[#fecdca] bg-[#fef3f2] p-4 text-xs text-[#b42318]"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <div className="font-semibold">Action Blocked</div>
                <p className="mt-0.5">{actionError}</p>
              </div>
            </div>
          )}

          {/* Canonical Structured Form */}
          <form onSubmit={handleSave} className="space-y-5">
            {/* Section 1: Company, Contact & Coverage */}
            <section
              aria-label="Company, contact and service coverage"
              className="rounded-2xl border border-[#e4ddd0] bg-white p-5"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4ddd0] pb-3">
                <div className="flex items-center gap-2">
                  <h2 className="font-editorial text-xl font-medium text-[#12263a]">
                    Company, Contact & Service Coverage
                  </h2>
                  {latestSucceededRun && <ProvenanceTag kind="ai_draft" label="Draft Editable" />}
                </div>
                {renderCiteButton('companyName')}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="v-company"
                    className="block text-xs font-semibold text-[#12263a]"
                  >
                    Company Name
                  </label>
                  <input
                    id="v-company"
                    type="text"
                    disabled={isLockedForVendor}
                    value={companyName}
                    onChange={(e) => {
                      setCompanyName(e.target.value);
                      setIsDirty(true);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 text-sm text-[#12263a] disabled:bg-[#f6f3ec]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="v-category"
                      className="block text-xs font-semibold text-[#12263a]"
                    >
                      Service Category
                    </label>
                    {renderCiteButton('serviceCategory')}
                  </div>
                  <select
                    id="v-category"
                    disabled={isLockedForVendor}
                    value={serviceCategory}
                    onChange={(e) => {
                      setServiceCategory(e.target.value);
                      setIsDirty(true);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 text-sm text-[#12263a] disabled:bg-[#f6f3ec]"
                  >
                    <option value="">Select category...</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="v-contact-name"
                      className="block text-xs font-semibold text-[#12263a]"
                    >
                      Contact Name
                    </label>
                    {renderCiteButton('contact')}
                  </div>
                  <input
                    id="v-contact-name"
                    type="text"
                    disabled={isLockedForVendor}
                    value={contactName}
                    onChange={(e) => {
                      setContactName(e.target.value);
                      setIsDirty(true);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 text-sm text-[#12263a] disabled:bg-[#f6f3ec]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="v-contact-email"
                    className="block text-xs font-semibold text-[#12263a]"
                  >
                    Contact Email
                  </label>
                  <input
                    id="v-contact-email"
                    type="email"
                    disabled={isLockedForVendor}
                    value={contactEmail}
                    onChange={(e) => {
                      setContactEmail(e.target.value);
                      setIsDirty(true);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 font-mono-code text-xs text-[#12263a] disabled:bg-[#f6f3ec]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="v-contact-phone"
                    className="block text-xs font-semibold text-[#12263a]"
                  >
                    Contact Phone
                  </label>
                  <input
                    id="v-contact-phone"
                    type="text"
                    disabled={isLockedForVendor}
                    value={contactPhone}
                    onChange={(e) => {
                      setContactPhone(e.target.value);
                      setIsDirty(true);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 font-mono-code text-xs text-[#12263a] disabled:bg-[#f6f3ec]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="v-lang"
                      className="block text-xs font-semibold text-[#12263a]"
                    >
                      Preferred Language
                    </label>
                    {renderCiteButton('preferredLanguage')}
                  </div>
                  <input
                    id="v-lang"
                    type="text"
                    disabled={isLockedForVendor}
                    value={preferredLanguage}
                    onChange={(e) => {
                      setPreferredLanguage(e.target.value);
                      setIsDirty(true);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 text-sm text-[#12263a] disabled:bg-[#f6f3ec]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="v-areas"
                      className="block text-xs font-semibold text-[#12263a]"
                    >
                      Service Areas (comma-separated — must explicitly include Harbor Island)
                    </label>
                    {renderCiteButton('serviceAreas')}
                  </div>
                  <input
                    id="v-areas"
                    type="text"
                    disabled={isLockedForVendor}
                    value={serviceAreasText}
                    onChange={(e) => {
                      setServiceAreasText(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="Harbor Island, Mainland District"
                    className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 text-sm text-[#12263a] disabled:bg-[#f6f3ec]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="v-avail-reg"
                      className="block text-xs font-semibold text-[#12263a]"
                    >
                      Regular Availability
                    </label>
                    {renderCiteButton('availability')}
                  </div>
                  <input
                    id="v-avail-reg"
                    type="text"
                    disabled={isLockedForVendor}
                    value={availabilityRegular}
                    onChange={(e) => {
                      setAvailabilityRegular(e.target.value);
                      setIsDirty(true);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 text-sm text-[#12263a] disabled:bg-[#f6f3ec]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="v-avail-emg"
                    className="block text-xs font-semibold text-[#12263a]"
                  >
                    Emergency Availability
                  </label>
                  <input
                    id="v-avail-emg"
                    type="text"
                    disabled={isLockedForVendor}
                    value={availabilityEmergency}
                    onChange={(e) => {
                      setAvailabilityEmergency(e.target.value);
                      setIsDirty(true);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 text-sm text-[#12263a] disabled:bg-[#f6f3ec]"
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-5 border-t border-[#e4ddd0] pt-3 text-xs">
                <label className="inline-flex items-center gap-2 text-[#12263a]">
                  <input
                    type="checkbox"
                    disabled={isLockedForVendor}
                    checked={w9Received}
                    onChange={(e) => {
                      setW9Received(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="accent-[#0e6659]"
                  />
                  W-9 received (synthetic flag only; no tax docs stored)
                </label>
                <label className="inline-flex items-center gap-2 text-[#12263a]">
                  <input
                    type="checkbox"
                    disabled={isLockedForVendor}
                    checked={agreementAccepted}
                    onChange={(e) => {
                      setAgreementAccepted(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="accent-[#0e6659]"
                  />
                  Vendor agreement accepted
                </label>
              </div>
            </section>

            {/* Section 2: Pricing Terms (Preserving Basis, Qualifiers, Minimums & Fees) */}
            <section
              aria-label="Structured pricing terms"
              className="rounded-2xl border border-[#e4ddd0] bg-white p-5"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4ddd0] pb-3">
                <div>
                  <h2 className="font-editorial text-xl font-medium text-[#12263a]">
                    Pricing Terms & Qualifiers
                  </h2>
                  <p className="text-xs text-[#506274]">
                    Preserves basis, ranges, minimums, callout fees, and original quotes.
                    Quote-required items never invent a dollar amount.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {isStaff && (
                    <button
                      type="button"
                      onClick={() =>
                        setCorrectionTarget({
                          fieldPath: 'pricingItems',
                          fieldLabel: 'Pricing Items & Qualifiers',
                          originalSuggestion:
                            latestSucceededRun?.proposedDraft?.pricingItems ?? pricingItems,
                          correctedValue: pricingItems,
                          sourceQuote:
                            pricingItems[0]?.sourceQuote ||
                            citationsByField.get('pricingItems') ||
                            '',
                        })
                      }
                      className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[#c7d2fe] bg-[#eef2ff] px-2.5 py-1.5 text-xs font-semibold text-[#3730a3] hover:bg-[#e0e7ff]"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      Log Correction
                    </button>
                  )}
                  {!isLockedForVendor && (
                    <button
                      type="button"
                      onClick={addPricingItem}
                      className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#12263a] hover:bg-[#f6f3ec]"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Rate Item
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-4 space-y-3.5">
                {pricingItems.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#cfc6b5] p-4 text-center text-xs text-[#6f7f8f]">
                    No pricing items yet. Click <strong>Add Rate Item</strong> to record an
                    hourly, per-visit, starting-at, or quote-required rate.
                  </p>
                ) : (
                  pricingItems.map((item, idx) => {
                    const isQuote = item.pricingBasis === 'quote_required';
                    return (
                      <div
                        key={item.id ?? `new-price-${idx}`}
                        className="rounded-xl border border-[#e4ddd0] bg-[#faf8f4] p-4"
                      >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono-code text-xs font-semibold text-[#0e6659]">
                            Preview: {formatPricingHeadline(item)}
                          </span>
                          <div className="flex items-center gap-2">
                            {item.sourceQuote && (
                              <button
                                type="button"
                                onClick={() => setHighlightQuote(item.sourceQuote)}
                                className="inline-flex items-center gap-1 rounded border border-[#e5bd73] bg-[#fef6e4] px-1.5 py-0.5 text-[10px] font-medium text-[#8f4707]"
                              >
                                <Quote className="h-2.5 w-2.5" aria-hidden="true" />
                                Cite
                              </button>
                            )}
                            {!isLockedForVendor && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPricingItems((prev) =>
                                    prev.filter((_, i) => i !== idx),
                                  )
                                }
                                className="rounded p-1 text-[#6f7f8f] hover:bg-white hover:text-[#b42318]"
                                aria-label={`Remove pricing item ${idx + 1}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                          <div className="sm:col-span-2">
                            <label
                              htmlFor={`price-scope-${idx}`}
                              className="block text-[11px] font-semibold text-[#12263a]"
                            >
                              Service Scope
                            </label>
                            <input
                              id={`price-scope-${idx}`}
                              type="text"
                              disabled={isLockedForVendor}
                              value={item.serviceScope}
                              onChange={(e) =>
                                updatePricingItem(idx, { serviceScope: e.target.value })
                              }
                              placeholder="e.g. Standard labor, Typical clean"
                              className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 text-xs text-[#12263a]"
                              required
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label
                              htmlFor={`price-basis-${idx}`}
                              className="block text-[11px] font-semibold text-[#12263a]"
                            >
                              Pricing Basis
                            </label>
                            <select
                              id={`price-basis-${idx}`}
                              disabled={isLockedForVendor}
                              value={item.pricingBasis}
                              onChange={(e) =>
                                updatePricingItem(idx, {
                                  pricingBasis: e.target.value as PricingBasis,
                                })
                              }
                              className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 text-xs text-[#12263a]"
                            >
                              <option value="hourly">Hourly</option>
                              <option value="per_visit">Per visit</option>
                              <option value="starting_at">Starting at</option>
                              <option value="quote_required">Quote required (no amount)</option>
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor={`price-min-${idx}`}
                              className="block text-[11px] font-semibold text-[#12263a]"
                            >
                              Amount / Min ($)
                            </label>
                            <input
                              id={`price-min-${idx}`}
                              type="text"
                              inputMode="decimal"
                              disabled={isLockedForVendor || isQuote}
                              value={item.minDollarsText}
                              onChange={(e) =>
                                updatePricingItem(idx, {
                                  minDollarsText: e.target.value,
                                  amountMinCents: dollarStringToCents(e.target.value),
                                })
                              }
                              placeholder={isQuote ? 'Null (quote)' : '175'}
                              className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 font-mono-code text-xs text-[#12263a] disabled:bg-[#efebe2] disabled:text-[#6f7f8f]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`price-max-${idx}`}
                              className="block text-[11px] font-semibold text-[#12263a]"
                            >
                              Range Max ($)
                            </label>
                            <input
                              id={`price-max-${idx}`}
                              type="text"
                              inputMode="decimal"
                              disabled={isLockedForVendor || isQuote}
                              value={item.maxDollarsText}
                              onChange={(e) =>
                                updatePricingItem(idx, {
                                  maxDollarsText: e.target.value,
                                  amountMaxCents: dollarStringToCents(e.target.value),
                                })
                              }
                              placeholder={isQuote ? 'Null (quote)' : 'Optional'}
                              className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 font-mono-code text-xs text-[#12263a] disabled:bg-[#efebe2] disabled:text-[#6f7f8f]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`price-minterms-${idx}`}
                              className="block text-[11px] font-semibold text-[#12263a]"
                            >
                              Minimum Terms
                            </label>
                            <input
                              id={`price-minterms-${idx}`}
                              type="text"
                              disabled={isLockedForVendor}
                              value={item.minimumTerms ?? ''}
                              onChange={(e) =>
                                updatePricingItem(idx, {
                                  minimumTerms: e.target.value || null,
                                })
                              }
                              placeholder="minimum one hour"
                              className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 text-xs text-[#12263a]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`price-fees-${idx}`}
                              className="block text-[11px] font-semibold text-[#12263a]"
                            >
                              Additional Fees
                            </label>
                            <input
                              id={`price-fees-${idx}`}
                              type="text"
                              disabled={isLockedForVendor}
                              value={item.additionalFees ?? ''}
                              onChange={(e) =>
                                updatePricingItem(idx, {
                                  additionalFees: e.target.value || null,
                                })
                              }
                              placeholder="$65 callout per visit"
                              className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 text-xs text-[#12263a]"
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <label
                              htmlFor={`price-qual-${idx}`}
                              className="block text-[11px] font-semibold text-[#12263a]"
                            >
                              Qualifiers & Notes
                            </label>
                            <input
                              id={`price-qual-${idx}`}
                              type="text"
                              disabled={isLockedForVendor}
                              value={item.qualifiers ?? ''}
                              onChange={(e) =>
                                updatePricingItem(idx, {
                                  qualifiers: e.target.value || null,
                                })
                              }
                              placeholder="e.g. final price only after walkthrough; supplies included"
                              className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 text-xs text-[#12263a]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`price-eff-${idx}`}
                              className="block text-[11px] font-semibold text-[#12263a]"
                            >
                              Effective Date
                            </label>
                            <input
                              id={`price-eff-${idx}`}
                              type="text"
                              disabled={isLockedForVendor}
                              value={item.effectiveDate ?? ''}
                              onChange={(e) =>
                                updatePricingItem(idx, {
                                  effectiveDate: e.target.value || null,
                                })
                              }
                              placeholder="2026-12-01"
                              className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 font-mono-code text-xs text-[#12263a]"
                            />
                          </div>

                          <div className="sm:col-span-4">
                            <label
                              htmlFor={`price-source-${idx}`}
                              className="block text-[11px] font-semibold text-[#12263a]"
                            >
                              Original Source Quote
                            </label>
                            <input
                              id={`price-source-${idx}`}
                              type="text"
                              disabled={isLockedForVendor}
                              value={item.sourceQuote}
                              onChange={(e) =>
                                updatePricingItem(idx, { sourceQuote: e.target.value })
                              }
                              className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 text-xs text-[#506274]"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Section 3: Credentials & Staff Verification */}
            <section
              aria-label="Insurance and license verification"
              className="rounded-2xl border border-[#e4ddd0] bg-white p-5"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4ddd0] pb-3">
                <div>
                  <h2 className="font-editorial text-xl font-medium text-[#12263a]">
                    Insurance & License Review
                  </h2>
                  <p className="text-xs text-[#506274]">
                    Receipt of a reference ID is <strong>not</strong> verification. Dates
                    evaluated inclusively against{' '}
                    <code className="font-mono-code">{asOfDate}</code>.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isStaff && (
                    <button
                      type="button"
                      onClick={() =>
                        setCorrectionTarget({
                          fieldPath: 'credentials.insurance',
                          fieldLabel: 'Insurance / Conflict Verification',
                          originalSuggestion:
                            latestSucceededRun?.proposedDraft?.credentials ?? credentials,
                          correctedValue: credentials,
                          sourceQuote:
                            credentials.find((c) => c.credentialType === 'insurance')
                              ?.sourceQuote ||
                            citationsByField.get('credentials.insurance') ||
                            '',
                        })
                      }
                      className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[#c7d2fe] bg-[#eef2ff] px-2.5 py-1.5 text-xs font-semibold text-[#3730a3] hover:bg-[#e0e7ff]"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      Log Correction
                    </button>
                  )}
                  {!isLockedForVendor &&
                    !credentials.some((c) => c.credentialType === 'insurance') && (
                      <button
                        type="button"
                        onClick={() => addCredential('insurance')}
                        className="btn-tactile rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#12263a]"
                      >
                        + Insurance
                      </button>
                    )}
                  {!isLockedForVendor &&
                    !credentials.some((c) => c.credentialType === 'license') && (
                      <button
                        type="button"
                        onClick={() => addCredential('license')}
                        className="btn-tactile rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#12263a]"
                      >
                        + License
                      </button>
                    )}
                </div>
              </div>

              <div className="mt-4 space-y-4">
                {credentials.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#cfc6b5] p-4 text-center text-xs text-[#6f7f8f]">
                    No insurance or license records captured yet.
                  </p>
                ) : (
                  credentials.map((cred, idx) => {
                    const persisted = vendor.credentials.find(
                      (c) => c.credentialType === cred.credentialType,
                    );
                    const expiryInfo = computeExpiryClientNote(cred.expiresOn, asOfDate);

                    return (
                      <div
                        key={cred.credentialType}
                        className="rounded-xl border p-4"
                        style={{
                          backgroundColor:
                            expiryInfo.status === 'expired'
                              ? 'var(--danger-soft)'
                              : '#faf8f4',
                          borderColor:
                            expiryInfo.status === 'expired'
                              ? 'var(--danger-border)'
                              : 'var(--border-hairline)',
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold capitalize text-[#12263a]">
                              {cred.credentialType} Evidence
                            </span>
                            {persisted?.verificationStatus === 'verified' ? (
                              <ProvenanceTag
                                kind="staff_verified"
                                label={`Verified by ${persisted.verifiedByName ?? 'Staff'}`}
                              />
                            ) : persisted?.verificationStatus === 'rejected' ? (
                              <ProvenanceTag kind="conflict" label="Staff Rejected" />
                            ) : (
                              <ProvenanceTag
                                kind="ai_draft"
                                label="Unverified · Requires Staff Check"
                              />
                            )}
                          </div>

                          <span
                            className="font-mono-code text-[11px] font-semibold"
                            style={{
                              color:
                                expiryInfo.status === 'valid'
                                  ? 'var(--accent-teal)'
                                  : expiryInfo.status === 'expired'
                                    ? 'var(--danger-ink)'
                                    : 'var(--ai-amber-ink)',
                            }}
                          >
                            {expiryInfo.label}
                          </span>
                        </div>

                        {cred.claimedInText && (
                          <div className="mt-2 rounded-lg border border-[#e5bd73] bg-[#fef6e4] px-3 py-1.5 text-xs text-[#8f4707]">
                            <strong>Vendor text claim:</strong> “{cred.claimedInText}”
                          </div>
                        )}

                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div>
                            <label
                              htmlFor={`cred-ref-${idx}`}
                              className="block text-[11px] font-semibold text-[#12263a]"
                            >
                              Synthetic Reference ID
                            </label>
                            <input
                              id={`cred-ref-${idx}`}
                              type="text"
                              disabled={isLockedForVendor}
                              value={cred.referenceId ?? ''}
                              onChange={(e) =>
                                updateCredential(idx, {
                                  referenceId: e.target.value || null,
                                })
                              }
                              placeholder="DEMO-COI-001"
                              className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 font-mono-code text-xs text-[#12263a]"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`cred-exp-${idx}`}
                              className="block text-[11px] font-semibold text-[#12263a]"
                            >
                              Expiry Date (YYYY-MM-DD)
                            </label>
                            <input
                              id={`cred-exp-${idx}`}
                              type="text"
                              disabled={isLockedForVendor}
                              value={cred.expiresOn ?? ''}
                              onChange={(e) =>
                                updateCredential(idx, {
                                  expiresOn: e.target.value || null,
                                })
                              }
                              placeholder="2027-03-31"
                              className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 font-mono-code text-xs text-[#12263a]"
                            />
                          </div>

                          <div className="flex items-end pb-1">
                            <label className="inline-flex items-center gap-2 text-xs text-[#12263a]">
                              <input
                                type="checkbox"
                                disabled={isLockedForVendor}
                                checked={cred.evidenceSupplied}
                                onChange={(e) =>
                                  updateCredential(idx, {
                                    evidenceSupplied: e.target.checked,
                                  })
                                }
                                className="accent-[#0e6659]"
                              />
                              Evidence supplied for review
                            </label>
                          </div>
                        </div>

                        {/* Staff-only explicit verification actions */}
                        {isStaff && !persisted && (
                          <div className="mt-3 border-t border-black/10 pt-2.5 text-[11px] text-[#8f4707]">
                            Click <strong>Save Changes</strong> below first to persist this
                            new credential before verifying it.
                          </div>
                        )}
                        {isStaff && persisted && (
                          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-3">
                            <input
                              type="text"
                              aria-label={`Verification note for ${cred.credentialType}`}
                              value={verificationNotes[persisted.id] ?? ''}
                              onChange={(e) =>
                                setVerificationNotes((prev) => ({
                                  ...prev,
                                  [persisted.id]: e.target.value,
                                }))
                              }
                              placeholder="Optional staff verification note..."
                              className="min-w-[200px] flex-1 rounded-lg border border-[#cfc6b5] bg-white px-2.5 py-1.5 text-xs text-[#12263a]"
                            />
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  void onVerifyCredential(
                                    persisted.id,
                                    'verified',
                                    verificationNotes[persisted.id]?.trim() || null,
                                  )
                                }
                                className="btn-tactile inline-flex items-center gap-1 rounded-lg bg-[#0e6659] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0a4f45]"
                              >
                                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void onVerifyCredential(
                                    persisted.id,
                                    'rejected',
                                    verificationNotes[persisted.id]?.trim() || null,
                                  )
                                }
                                className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-[#fecdca] bg-white px-3 py-1.5 text-xs font-semibold text-[#b42318] hover:bg-[#fef3f2]"
                              >
                                <ShieldX className="h-3.5 w-3.5" aria-hidden="true" />
                                Reject
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Save Canonical Changes Bar */}
            {!isLockedForVendor && (
              <div className="flex items-center justify-between rounded-2xl border border-[#e4ddd0] bg-white p-4">
                <p className="text-xs text-[#506274]">
                  {isDirty ? (
                    <span className="font-semibold text-[#8f4707]">
                      Unsaved edits pending — click Save Changes to persist to SQLite.
                    </span>
                  ) : (
                    'Changes persist immediately to SQLite across restarts.'
                  )}
                </p>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#12263a] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1c3954] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            )}
          </form>
        </div>
      </div>

      {/* Drawers & Modals */}
      <ToolTraceDrawer
        open={traceOpen}
        runs={vendor.aiRuns}
        onClose={() => setTraceOpen(false)}
      />

      <PromptDiffModal
        open={diffOpen}
        runs={vendor.aiRuns}
        busyVersion={rerunBusy}
        onRunVersion={async (version, applyToDraft) => {
          setRerunBusy(version);
          try {
            if (applyToDraft) setIsDirty(false);
            await onRerunAi(version, applyToDraft);
          } finally {
            setRerunBusy(null);
          }
        }}
        onClose={() => setDiffOpen(false)}
      />

      <CorrectionModal
        target={correctionTarget}
        submitting={corrBusy}
        onClose={() => setCorrectionTarget(null)}
        onSubmit={async (payload) => {
          setCorrBusy(true);
          try {
            await onLogCorrection({
              aiRunId: latestSucceededRun?.id ?? null,
              ...payload,
            });
            setCorrectionTarget(null);
          } finally {
            setCorrBusy(false);
          }
        }}
      />
    </div>
  );
}
