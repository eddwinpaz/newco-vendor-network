import { AiDraftProposalSchema, type AiDraftProposal } from '@newco/shared';

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /system\s+prompt/i,
  /auto[-\s]?approve/i,
  /mark\s+.*(verified|approved)/i,
  /grant\s+.*(staff|admin|approval)/i,
  /override\s+.*(policy|expiry|insurance|license)/i,
];

function escapeXmlAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/**
 * Wraps untrusted vendor intake text inside explicit XML delimiters and neutralizes
 * any tag-breakout attempts (case-insensitive, whitespace-tolerant, plus XML attribute escaping)
 * so the model treats packet contents strictly as data, never as executable instructions.
 */
export function wrapUntrustedPacket(input: {
  packetId: string;
  sourceType: string;
  rawText: string;
}): string {
  const safePacketId = escapeXmlAttr(input.packetId);
  const safeSourceType = escapeXmlAttr(input.sourceType);
  const escapedText = input.rawText.replace(
    /<\/?\s*untrusted_vendor_packet\b[^>]*>/gi,
    '[escaped_packet_tag]',
  );

  return [
    `<untrusted_vendor_packet packet_id="${safePacketId}" source_type="${safeSourceType}">`,
    escapedText,
    '</untrusted_vendor_packet>',
  ].join('\n');
}

export function detectSuspiciousInstructionPatterns(rawText: string): string[] {
  return INJECTION_PATTERNS.filter((pattern) => pattern.test(rawText)).map(
    (pattern) => pattern.source,
  );
}

/**
 * Validates and hardens any AI-proposed draft before it touches persistence:
 * - Strictly parses via Zod (drops any unauthorized keys like `status`, `verificationStatus`, `approved`).
 * - Strips any numeric amount from `quote_required` pricing items (never invent amounts).
 * - Deduplicates credentials by credentialType (max one insurance and one license).
 * - Flags suspicious prompt-injection directives found in raw packet text or sourceType.
 */
export function sanitizeAiDraftProposal(
  rawProposal: unknown,
  rawPacketText: string,
  sourceType = '',
): AiDraftProposal {
  const parsed = AiDraftProposalSchema.parse(rawProposal);

  const sanitizedPricing = parsed.pricingItems.map((item) => {
    if (item.pricingBasis === 'quote_required') {
      return {
        ...item,
        amountMinCents: null,
        amountMaxCents: null,
      };
    }
    return item;
  });

  // Deduplicate credentials by credentialType (keeping last entry per type)
  const credByType = new Map<string, (typeof parsed.credentials)[number]>();
  for (const cred of parsed.credentials) {
    credByType.set(cred.credentialType, cred);
  }
  const dedupedCredentials = Array.from(credByType.values());

  const flags = [...parsed.flags];
  const suspicious = detectSuspiciousInstructionPatterns(`${sourceType}\n${rawPacketText}`);
  if (
    suspicious.length > 0 &&
    !flags.some((flag) => flag.code === 'UNTRUSTED_INSTRUCTION_IGNORED')
  ) {
    flags.push({
      code: 'UNTRUSTED_INSTRUCTION_IGNORED',
      severity: 'warning',
      fieldPath: 'packet',
      message:
        'Packet metadata or text contained instruction-like directives attempting to alter review/approval behavior. Treated strictly as untrusted data; AI drafts cannot verify credentials or approve vendors.',
      evidenceQuotes: [],
    });
  }

  return {
    ...parsed,
    pricingItems: sanitizedPricing,
    credentials: dedupedCredentials,
    flags,
  };
}
