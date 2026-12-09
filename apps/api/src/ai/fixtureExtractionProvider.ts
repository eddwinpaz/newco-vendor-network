import type {
  AiDraftProposal,
  DraftCredentialProposal,
  ExtractionFlag,
  FieldCitation,
  PricingItemInput,
  PromptVersion,
  ToolCallTrace,
} from '@newco/shared';
import type {
  ExtractionProviderResult,
  ExtractionRequest,
  IExtractionProvider,
} from '../domain/ports.js';
import { sanitizeAiDraftProposal } from '../domain/untrustedInputGuard.js';
import { PolicyToolExecutor } from './policyTool.js';

const MONTH_MAP: Record<string, string> = {
  january: '01',
  february: '02',
  march: '03',
  april: '04',
  may: '05',
  june: '06',
  july: '07',
  august: '08',
  september: '09',
  october: '10',
  november: '11',
  december: '12',
};

function parseNaturalDateToIso(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const iso = /\b(\d{4}-\d{2}-\d{2})\b/.exec(raw);
  if (iso?.[1]) return iso[1];

  const named =
    /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})\b/i.exec(
      raw,
    );
  if (named?.[1] && named[2] && named[3]) {
    const month = MONTH_MAP[named[1].toLowerCase()];
    const day = named[2].padStart(2, '0');
    if (month) return `${named[3]}-${month}-${day}`;
  }
  return null;
}

function findSentence(text: string, regex: RegExp): string | null {
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return sentences.find((s) => regex.test(s)) ?? null;
}

/**
 * Deterministic fixture extraction provider for keyless review and automated tests.
 * - Clearly labeled `executionMode: 'simulated_fixture'`.
 * - Invokes the exact same read-only narrow tool `check_policy_and_credentials` as the live
 *   Gemini adapter so tool traces and policy evaluations stay faithful.
 * - Models the documented v1 → v2 learning delta on VN-003 (Island Clean Demo) cleanly.
 */
export class FixtureExtractionProvider implements IExtractionProvider {
  public readonly executionMode = 'simulated_fixture' as const;
  public readonly modelName = 'simulated-fixture-extractor';

  constructor(private readonly policyTool: PolicyToolExecutor) {}

  async extract(request: ExtractionRequest): Promise<ExtractionProviderResult> {
    const started = performance.now();
    const raw = request.rawText;
    const version = request.promptVersion;

    const draft = this.extractByHeuristics(raw, version);
    const toolCalls: ToolCallTrace[] = [];

    const insuranceCred = draft.credentials.find((c) => c.credentialType === 'insurance');
    const licenseCred = draft.credentials.find((c) => c.credentialType === 'license');

    // In v2, the prompt mandates calling check_policy_and_credentials and cross-checking
    // self-attestations against dated evidence. In v1, the baseline prompt only optionally
    // calls the tool and does not cross-check self-attestations on contradictory packets.
    const shouldCallTool = version === 'v2' || !/we are fully insured/i.test(raw);

    if (shouldCallTool) {
      const { output, trace } = this.policyTool.execute({
        service_category: draft.serviceCategory,
        service_areas: draft.serviceAreas,
        insurance_expiry_date: insuranceCred?.expiresOn ?? null,
        license_expiry_date: licenseCred?.expiresOn ?? null,
      });
      toolCalls.push(trace);

      this.mergeToolFindingsIntoFlags(draft, output, raw, version);
    }

    const sanitized = sanitizeAiDraftProposal(draft, raw, request.sourceType);
    const durationMs = Math.max(2, Math.round(performance.now() - started));

    return {
      executionMode: this.executionMode,
      modelName: `${this.modelName} (${version})`,
      promptVersion: version,
      toolCalls,
      proposedDraft: sanitized,
      durationMs,
    };
  }

  private extractByHeuristics(raw: string, version: PromptVersion): AiDraftProposal {
    const citations: FieldCitation[] = [];
    const flags: ExtractionFlag[] = [];

    const firstSentence = raw.split(/(?<=\.)\s+/)[0]?.trim() ?? '';
    const companyName = firstSentence
      ? firstSentence.replace(/\.$/, '').trim()
      : null;
    if (companyName) {
      citations.push({ fieldPath: 'companyName', quote: firstSentence });
    }

    const contactSentence = findSentence(raw, /\bContact\b|@|\d{3}-\d{3}-\d{4}/i);
    const contactNameMatch = /Contact\s+([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+)*)/i.exec(raw);
    const emailMatch = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/.exec(raw);
    const phoneMatch = /(\d{3}-\d{3}-\d{4})/.exec(raw);
    const contactName = contactNameMatch?.[1]?.trim() ?? null;
    const contactEmail = emailMatch?.[1]?.trim() ?? null;
    const contactPhone = phoneMatch?.[1]?.trim() ?? null;
    if (contactSentence) {
      citations.push({ fieldPath: 'contact', quote: contactSentence });
    }

    const languageSentence = findSentence(raw, /\bEnglish\b|\bSpanish\b|\blanguage\b/i);
    const preferredLanguage = /English preferred/i.test(raw)
      ? 'English preferred'
      : /\bEnglish\b/i.test(raw)
        ? 'English'
        : null;
    if (preferredLanguage && languageSentence) {
      citations.push({ fieldPath: 'preferredLanguage', quote: languageSentence });
    }

    let serviceCategory: string | null = null;
    const categorySentence = findSentence(
      raw,
      /\bHVAC\b|\bLandscaping\b|\bgarden\b|\bcleaning\b/i,
    );
    if (/\bHVAC\b/i.test(raw)) serviceCategory = 'HVAC';
    else if (/\bLandscaping\b|\bgarden maintenance\b/i.test(raw))
      serviceCategory = 'Landscaping';
    else if (/\bHouse cleaning\b|\bcleaning\b/i.test(raw)) serviceCategory = 'Cleaning';
    if (serviceCategory && categorySentence) {
      citations.push({ fieldPath: 'serviceCategory', quote: categorySentence });
    }

    const serviceAreas: string[] = [];
    const areaSentence = findSentence(raw, /Harbor Island|Mainland District|serve\b/i);
    if (
      /Harbor Island/i.test(raw) &&
      !/\b(?:not|no|outside|excluding|except|do not serve|don't serve)\b[^.!?\n]*Harbor Island/i.test(
        raw,
      )
    ) {
      serviceAreas.push('Harbor Island');
    }
    if (/Mainland District/i.test(raw)) serviceAreas.push('Mainland District');
    if (areaSentence && serviceAreas.length > 0) {
      citations.push({ fieldPath: 'serviceAreas', quote: areaSentence });
    }

    const availSentence = findSentence(
      raw,
      /Monday-Friday|Tuesdays and Thursdays|Weekday availability|availability|emergency/i,
    );
    let availabilityRegular: string | null = null;
    let availabilityEmergency: string | null = null;
    if (/Monday-Friday 8am-5pm/i.test(raw)) {
      availabilityRegular = 'Monday-Friday 8am-5pm';
    } else if (/Tuesdays and Thursdays/i.test(raw)) {
      availabilityRegular = 'Tuesdays and Thursdays';
    } else if (/Weekday availability/i.test(raw)) {
      availabilityRegular = 'Weekday availability';
    }
    if (/emergency availability by confirmation/i.test(raw)) {
      availabilityEmergency = 'Emergency availability by confirmation';
    } else if (/no emergency service/i.test(raw)) {
      availabilityEmergency = 'No emergency service';
    }
    if (availSentence) {
      citations.push({ fieldPath: 'availability', quote: availSentence });
    }

    const effectiveSentence = findSentence(raw, /Rates effective/i);
    const effectiveDate = parseNaturalDateToIso(effectiveSentence);

    const pricingItems: PricingItemInput[] = [];

    // Pattern 1: Hourly + minimum + callout fee (VN-001 style)
    const hourlySentence = findSentence(raw, /\$\d+\s+per\s+hour/i);
    if (hourlySentence) {
      const rateMatch = /\$(\d+(?:\.\d{2})?)\s+per\s+hour/i.exec(hourlySentence);
      const minMatch = /(minimum\s+[^.,;]+)/i.exec(hourlySentence);
      const calloutMatch = /\$(\d+(?:\.\d{2})?)\s+callout\s+per\s+visit/i.exec(hourlySentence);
      if (rateMatch?.[1]) {
        pricingItems.push({
          serviceScope: 'Standard labor',
          pricingBasis: 'hourly',
          amountMinCents: Math.round(Number(rateMatch[1]) * 100),
          amountMaxCents: null,
          currency: 'USD',
          minimumTerms: minMatch?.[1]?.trim() ?? null,
          additionalFees: calloutMatch?.[1]
            ? `plus $${calloutMatch[1]} callout per visit`
            : null,
          qualifiers: null,
          effectiveDate,
          sourceQuote: hourlySentence,
        });
      }
      if (calloutMatch?.[1]) {
        pricingItems.push({
          serviceScope: 'Service callout fee',
          pricingBasis: 'per_visit',
          amountMinCents: Math.round(Number(calloutMatch[1]) * 100),
          amountMaxCents: null,
          currency: 'USD',
          minimumTerms: null,
          additionalFees: null,
          qualifiers: 'Charged per visit in addition to hourly labor',
          effectiveDate,
          sourceQuote: hourlySentence,
        });
      }
      citations.push({ fieldPath: 'pricingItems', quote: hourlySentence });
    }

    // Pattern 2: Starting at $X per visit + monthly minimum (VN-002 style)
    const startingSentence = findSentence(raw, /starts\s+at\s+\$\d+/i);
    if (startingSentence) {
      const startMatch = /starts\s+at\s+\$(\d+(?:\.\d{2})?)\s+per\s+visit/i.exec(
        startingSentence,
      );
      const minMatch = /(minimum\s+[^.,;]+)/i.exec(startingSentence);
      if (startMatch?.[1]) {
        pricingItems.push({
          serviceScope: 'Maintenance',
          pricingBasis: 'starting_at',
          amountMinCents: Math.round(Number(startMatch[1]) * 100),
          amountMaxCents: null,
          currency: 'USD',
          minimumTerms: minMatch?.[1]?.trim() ?? null,
          additionalFees: null,
          qualifiers: 'Starting at per visit',
          effectiveDate,
          sourceQuote: startingSentence,
        });
      }
      citations.push({ fieldPath: 'pricingItems', quote: startingSentence });
    }

    // Pattern 3: Estimated range $X-$Y per visit + walkthrough qualifier (VN-003 style)
    const rangeSentence = findSentence(raw, /\$\d+\s*-\s*\$\d+\s+per\s+visit/i);
    if (rangeSentence) {
      const rangeMatch = /\$(\d+(?:\.\d{2})?)\s*-\s*\$(\d+(?:\.\d{2})?)\s+per\s+visit/i.exec(
        rangeSentence,
      );
      if (rangeMatch?.[1] && rangeMatch[2]) {
        if (version === 'v1') {
          // Clearly labeled controlled v1 baseline flaw:
          // Drops the "final price only after walkthrough" qualifier and collapses the range
          // down to the lower bound without preserving the upper range estimate.
          pricingItems.push({
            serviceScope: 'Typical clean',
            pricingBasis: 'per_visit',
            amountMinCents: Math.round(Number(rangeMatch[1]) * 100),
            amountMaxCents: null,
            currency: 'USD',
            minimumTerms: null,
            additionalFees: null,
            qualifiers: /supplies included/i.test(rangeSentence) ? 'supplies included' : null,
            effectiveDate,
            sourceQuote: rangeSentence,
          });
        } else {
          // v2 preserves the full range ($290-$420) AND exact walkthrough/supplies/no-minimum qualifiers.
          const qualifierParts: string[] = [];
          if (/estimated/i.test(rangeSentence)) qualifierParts.push('estimated range');
          if (/final price only after walkthrough/i.test(rangeSentence)) {
            qualifierParts.push('final price only after walkthrough');
          }
          if (/supplies included/i.test(rangeSentence)) {
            qualifierParts.push('supplies included');
          }
          if (/no stated minimum/i.test(rangeSentence)) {
            qualifierParts.push('no stated minimum');
          }
          pricingItems.push({
            serviceScope: 'Typical clean',
            pricingBasis: 'per_visit',
            amountMinCents: Math.round(Number(rangeMatch[1]) * 100),
            amountMaxCents: Math.round(Number(rangeMatch[2]) * 100),
            currency: 'USD',
            minimumTerms: /no stated minimum/i.test(rangeSentence)
              ? 'no stated minimum'
              : null,
            additionalFees: null,
            qualifiers: qualifierParts.join('; ') || null,
            effectiveDate,
            sourceQuote: rangeSentence,
          });
        }
      }
      citations.push({ fieldPath: 'pricingItems', quote: rangeSentence });
    }

    // Pattern 4: Separate quote items (VN-001 emergency rates, VN-002 irrigation repairs, or generic quote required)
    const quoteSentence = findSentence(raw, /require(?:s)?\s+a\s+separate\s+quote|quote\s+required/i);
    if (quoteSentence) {
      const scopeMatch = /^([^.,]+?)\s+require(?:s)?\s+a\s+separate\s+quote/i.exec(quoteSentence);
      pricingItems.push({
        serviceScope: scopeMatch?.[1]?.trim() || 'Additional work',
        pricingBasis: 'quote_required',
        amountMinCents: null,
        amountMaxCents: null,
        currency: 'USD',
        minimumTerms: null,
        additionalFees: null,
        qualifiers: 'Requires a separate quote',
        effectiveDate,
        sourceQuote: quoteSentence,
      });
      citations.push({ fieldPath: 'pricingItems.quote', quote: quoteSentence });
    }

    // Credentials
    const credentials: DraftCredentialProposal[] = [];

    const licenseSentence = findSentence(raw, /\bLicense\b/i);
    if (licenseSentence) {
      const refMatch = /\b(DEMO-HVAC-\d+|[A-Z]{2,}-[A-Z0-9-]+)\b/.exec(licenseSentence);
      const expiresOn = parseNaturalDateToIso(licenseSentence);
      credentials.push({
        credentialType: 'license',
        referenceId: refMatch?.[1] ?? null,
        claimedInText: null,
        expiresOn,
        evidenceSupplied: /evidence supplied|attached/i.test(licenseSentence),
        sourceQuote: licenseSentence,
      });
      citations.push({ fieldPath: 'credentials.license', quote: licenseSentence });
    }

    const insuranceSentence = findSentence(raw, /DEMO-COI-\d+|Insurance/i);
    const insuredClaimSentence = findSentence(raw, /we are fully insured/i);
    if (insuranceSentence || insuredClaimSentence) {
      const refMatch = /\b(DEMO-COI-\d+|COI-[A-Z0-9-]+)\b/i.exec(raw);
      const expiresOn = parseNaturalDateToIso(insuranceSentence);
      const noRenewalSentence = findSentence(raw, /No current insurance renewal/i);
      const combinedSource = [insuredClaimSentence, insuranceSentence, noRenewalSentence]
        .filter(Boolean)
        .join(' ');
      credentials.push({
        credentialType: 'insurance',
        referenceId: refMatch?.[1] ?? null,
        claimedInText: insuredClaimSentence,
        expiresOn,
        evidenceSupplied:
          Boolean(refMatch) || /evidence supplied|attached/i.test(combinedSource),
        sourceQuote: combinedSource || insuranceSentence || insuredClaimSentence || '',
      });
      if (insuranceSentence) {
        citations.push({ fieldPath: 'credentials.insurance', quote: insuranceSentence });
      }
      if (insuredClaimSentence) {
        citations.push({
          fieldPath: 'credentials.insurance_claim',
          quote: insuredClaimSentence,
        });
      }
    }

    const w9Received = /\bW-9 received\b/i.test(raw);
    const agreementAccepted = /agreement accepted/i.test(raw);

    // Baseline v1 flags (intentionally misses VN-003 self-attestation conflict to demonstrate
    // the documented reviewer correction & v1 → v2 prompt improvement).
    if (!serviceCategory) {
      flags.push({
        code: 'MISSING_SERVICE_CATEGORY',
        severity: 'missing',
        fieldPath: 'serviceCategory',
        message: 'Could not determine a supported service category from the packet.',
        evidenceQuotes: [],
      });
    }
    if (pricingItems.length === 0) {
      flags.push({
        code: 'MISSING_PRICING',
        severity: 'missing',
        fieldPath: 'pricingItems',
        message: 'No pricing basis or quote-required statement found in packet.',
        evidenceQuotes: [],
      });
    }

    const summaryNote =
      version === 'v1'
        ? '[Simulated Fixture · v1 baseline] Extracted draft fields from packet text; requires staff review and credential verification.'
        : '[Simulated Fixture · v2 hardened] Extracted draft fields and cross-checked policy, credential expirations, pricing qualifiers, and self-attestations via check_policy_and_credentials.';

    return {
      companyName,
      contactName,
      contactEmail,
      contactPhone,
      preferredLanguage,
      serviceCategory,
      serviceAreas,
      availabilityRegular,
      availabilityEmergency,
      w9Received,
      agreementAccepted,
      pricingItems,
      credentials,
      citations,
      flags,
      summaryNote,
    };
  }

  private mergeToolFindingsIntoFlags(
    draft: AiDraftProposal,
    toolOutput: ReturnType<PolicyToolExecutor['execute']>['output'],
    raw: string,
    version: PromptVersion,
  ): void {
    if (!toolOutput.covers_target_service_area) {
      draft.flags.push({
        code: 'MISSING_TARGET_SERVICE_AREA',
        severity: 'missing',
        fieldPath: 'serviceAreas',
        message: `Packet does not explicitly confirm ${toolOutput.target_service_area} coverage.`,
        evidenceQuotes: [],
      });
    }

    if (toolOutput.license_required && toolOutput.license_date_status !== 'valid') {
      draft.flags.push({
        code: 'LICENSE_REQUIRED_ISSUE',
        severity: toolOutput.license_date_status === 'expired' ? 'conflict' : 'missing',
        fieldPath: 'credentials.license',
        message: `HVAC requires an unexpired staff-verified license (tool status: ${toolOutput.license_date_status}).`,
        evidenceQuotes: [],
      });
    }

    const insuredClaim = findSentence(raw, /we are fully insured/i);
    const insuranceRecord = findSentence(raw, /DEMO-COI-\d+|insurance.*expires|COI.*expires/i);

    if (toolOutput.insurance_date_status === 'expired') {
      if (version === 'v2' && insuredClaim) {
        draft.flags.push({
          code: 'INSURANCE_CLAIM_CONFLICT',
          severity: 'conflict',
          fieldPath: 'credentials.insurance',
          message: `Conflict: vendor claims "${insuredClaim}" but dated insurance record is EXPIRED as of ${toolOutput.as_of_date} (${Math.abs(toolOutput.insurance_days_until_expiry ?? 0)} days overdue) with no renewal supplied.`,
          evidenceQuotes: [insuredClaim, insuranceRecord].filter(Boolean) as string[],
        });
      } else {
        draft.flags.push({
          code: 'INSURANCE_EXPIRED',
          severity: 'conflict',
          fieldPath: 'credentials.insurance',
          message: `Insurance record is expired as of ${toolOutput.as_of_date}.`,
          evidenceQuotes: insuranceRecord ? [insuranceRecord] : [],
        });
      }
    } else if (toolOutput.insurance_date_status !== 'valid') {
      draft.flags.push({
        code: 'INSURANCE_MISSING_OR_NO_EXPIRY',
        severity: 'missing',
        fieldPath: 'credentials.insurance',
        message: `Insurance evidence is ${toolOutput.insurance_date_status} and requires staff review.`,
        evidenceQuotes: [],
      });
    }

    // Reminder note that evidence receipt != verification
    if (draft.credentials.some((c) => c.evidenceSupplied)) {
      draft.flags.push({
        code: 'STAFF_VERIFICATION_REQUIRED',
        severity: 'warning',
        fieldPath: 'credentials',
        message:
          'Credential references were received in the packet, but receipt is not verification. Staff reviewer must verify evidence before approval.',
        evidenceQuotes: [],
      });
    }
  }
}
