import { useState } from 'react';
import type {
  FixturePacket,
  PromptVersion,
  SessionUser,
} from '@newco/shared';
import {
  AlertTriangle,
  FileText,
  PenLine,
  Shield,
  Sparkles,
  ZapOff,
} from 'lucide-react';
import type { IntakeResponse, MetaResponse } from '../../api/client.js';
import { ExecutionModePill } from '../../components/ProvenanceBadge.js';

export function IntakePage({
  user,
  meta,
  fixturePackets,
  onSubmitIntake,
}: {
  user: SessionUser;
  meta: MetaResponse | null;
  fixturePackets: FixturePacket[];
  onSubmitIntake: (payload: {
    vendorId?: string;
    packetId?: string;
    sourceType: string;
    rawText: string;
    promptVersion: PromptVersion;
    simulateAiFailure: boolean;
    manualOnly: boolean;
  }) => Promise<IntakeResponse>;
}) {
  const [packetId, setPacketId] = useState('');
  const [vendorId, setVendorId] = useState(user.vendorId ?? '');
  const [sourceType, setSourceType] = useState('vendor intake email');
  const [rawText, setRawText] = useState('');
  const [promptVersion, setPromptVersion] = useState<PromptVersion>('v2');
  const [simulateAiFailure, setSimulateAiFailure] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isStaff = user.role === 'staff';

  function loadFixture(pkt: FixturePacket) {
    setPacketId(pkt.packet_id);
    setSourceType(pkt.source_type);
    setRawText(pkt.text);
    if (isStaff) {
      setVendorId(pkt.vendor_id);
    }
    setError(null);
  }

  async function submit(manualOnly: boolean) {
    if (rawText.trim().length < 10) {
      setError('Please paste a vendor packet (at least 10 characters) before submitting.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSubmitIntake({
        vendorId: isStaff ? vendorId.trim() || undefined : user.vendorId ?? undefined,
        packetId: packetId.trim() || undefined,
        sourceType: sourceType.trim() || 'vendor intake submission',
        rawText: rawText.trim(),
        promptVersion,
        simulateAiFailure: manualOnly ? false : simulateAiFailure,
        manualOnly,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Intake submission failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-medium text-[#12263a]">
            Vendor Packet Intake Desk
          </h1>
          <p className="mt-1 text-sm text-[#506274]">
            Paste raw vendor email or intake notes. Original text is saved verbatim as immutable
            evidence before AI drafts structured fields for staff verification.
          </p>
        </div>
        {meta && <ExecutionModePill mode={meta.ai.executionMode} promptVersion={promptVersion} />}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main Intake Form */}
        <section
          aria-label="Vendor packet form"
          className="rounded-2xl border border-[#e4ddd0] bg-white p-6 lg:col-span-8"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          {/* Quick-fill synthetic fixture buttons */}
          {fixturePackets.length > 0 && (
            <div className="mb-5 rounded-xl border border-[#e4ddd0] bg-[#faf8f4] p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6f7f8f]">
                Load Supplied Synthetic Fixture Packet
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {fixturePackets.map((pkt) => (
                  <button
                    key={pkt.packet_id}
                    type="button"
                    onClick={() => loadFixture(pkt)}
                    className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-[#cfc6b5] bg-white px-3 py-1.5 text-xs font-semibold text-[#12263a] hover:border-[#0e6659] hover:text-[#0e6659]"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#0e6659]" aria-hidden="true" />
                    <span className="font-mono-code">{pkt.packet_id}</span>
                    <span className="text-[#506274]">
                      · {pkt.text.split('.')[0]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit(false);
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="intake-packet-id"
                  className="block text-xs font-semibold text-[#12263a]"
                >
                  Packet ID (optional)
                </label>
                <input
                  id="intake-packet-id"
                  type="text"
                  value={packetId}
                  onChange={(e) => setPacketId(e.target.value)}
                  placeholder="e.g. VN-003"
                  className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 font-mono-code text-xs text-[#12263a]"
                />
              </div>

              <div>
                <label
                  htmlFor="intake-source-type"
                  className="block text-xs font-semibold text-[#12263a]"
                >
                  Source Type
                </label>
                <input
                  id="intake-source-type"
                  type="text"
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value)}
                  placeholder="vendor intake email"
                  className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 text-xs text-[#12263a]"
                />
              </div>

              <div>
                <label
                  htmlFor="intake-vendor-id"
                  className="block text-xs font-semibold text-[#12263a]"
                >
                  Target Vendor ID
                </label>
                <input
                  id="intake-vendor-id"
                  type="text"
                  value={vendorId}
                  onChange={(e) => setVendorId(e.target.value)}
                  disabled={!isStaff}
                  placeholder={isStaff ? 'auto-generated if blank' : user.vendorId ?? ''}
                  className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 font-mono-code text-xs text-[#12263a] disabled:bg-[#f6f3ec] disabled:text-[#6f7f8f]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="intake-raw-text"
                  className="block text-xs font-semibold text-[#12263a]"
                >
                  Raw Vendor Packet Text
                </label>
                <span className="font-mono-code text-[11px] text-[#6f7f8f]">
                  {rawText.length} chars
                </span>
              </div>
              <textarea
                id="intake-raw-text"
                rows={8}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste raw vendor email, pricing details, service areas, availability, and synthetic insurance/license references..."
                className="mt-1.5 w-full rounded-xl border border-[#cfc6b5] bg-[#fcfbf8] p-3.5 text-sm leading-relaxed text-[#12263a]"
                required
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#fecdca] bg-[#fef3f2] px-3.5 py-2.5 text-xs text-[#b42318]"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#0e6659] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0a4f45] disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {submitting
                  ? 'Drafting with AI...'
                  : simulateAiFailure
                    ? 'Submit Packet (Trigger AI Failure Fallback)'
                    : 'Save Packet & Generate AI Draft'}
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void submit(true)}
                className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-[#cfc6b5] bg-white px-4 py-2.5 text-sm font-semibold text-[#12263a] hover:bg-[#f6f3ec] disabled:opacity-50"
              >
                <PenLine className="h-4 w-4 text-[#4a5d6e]" aria-hidden="true" />
                Save & Enter Manually (Skip AI)
              </button>
            </div>
          </form>
        </section>

        {/* Right Controls & Safeguards */}
        <aside className="space-y-4 lg:col-span-4">
          <div
            className="rounded-2xl border border-[#e4ddd0] bg-white p-5"
            style={{ boxShadow: 'var(--shadow-card)' }}
          >
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#6f7f8f]">
              Extraction Controls
            </h2>

            <fieldset className="mt-3 space-y-2">
              <legend className="text-xs font-semibold text-[#12263a]">
                Prompt / Extraction Rule Version
              </legend>
              {(meta?.ai.prompts ?? [
                {
                  version: 'v2' as const,
                  title: 'Hardened Conflict & Qualifier Extraction (v2)',
                  changelog: 'Checks self-attestations against dated COI records and preserves range qualifiers.',
                },
                {
                  version: 'v1' as const,
                  title: 'Baseline Extraction (v1)',
                  changelog: 'Initial baseline prompt before VN-003 reviewer correction.',
                },
              ])
                .slice()
                .reverse()
                .map((p) => (
                  <label
                    key={p.version}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs ${
                      promptVersion === p.version
                        ? 'border-[#0e6659] bg-[#f4fbf9]'
                        : 'border-[#e4ddd0] bg-[#faf8f4]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="promptVersion"
                      value={p.version}
                      checked={promptVersion === p.version}
                      onChange={() => setPromptVersion(p.version)}
                      className="mt-0.5 accent-[#0e6659]"
                    />
                    <div>
                      <div className="font-semibold text-[#12263a]">{p.title}</div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#506274]">
                        {p.changelog}
                      </p>
                    </div>
                  </label>
                ))}
            </fieldset>

            <div className="mt-4 border-t border-[#e4ddd0] pt-4">
              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#e5bd73] bg-[#fef6e4] p-3 text-xs">
                <input
                  type="checkbox"
                  checked={simulateAiFailure}
                  onChange={(e) => setSimulateAiFailure(e.target.checked)}
                  className="mt-0.5 accent-[#8f4707]"
                />
                <div>
                  <div className="flex items-center gap-1.5 font-semibold text-[#8f4707]">
                    <ZapOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Simulate AI Provider Failure
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#8f4707]/90">
                    Demonstrates graceful degradation: raw packet persists and manual entry/review
                    stays fully usable when the model fails.
                  </p>
                </div>
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-[#e4ddd0] bg-[#faf8f4] p-5 text-xs text-[#4a5d6e]">
            <div className="flex items-center gap-2 font-semibold text-[#12263a]">
              <Shield className="h-4 w-4 text-[#0e6659]" aria-hidden="true" />
              Untrusted Input & Authority Guardrails
            </div>
            <ul className="mt-2.5 space-y-1.5 leading-relaxed">
              <li>• Packet text is isolated inside untrusted delimiters before model extraction.</li>
              <li>
                • Model may invoke only the read-only{' '}
                <code className="font-mono-code text-[11px]">check_policy_and_credentials</code>{' '}
                tool.
              </li>
              <li>• AI proposes drafts only; receipt of COI/license IDs is never verification.</li>
              <li>• Pricing bases & qualifiers are preserved verbatim; missing rates stay null.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
