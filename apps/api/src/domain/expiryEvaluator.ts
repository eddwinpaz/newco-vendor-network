import type { CredentialDateStatus } from '@newco/shared';

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export interface ExpiryEvaluation {
  status: CredentialDateStatus;
  daysUntilExpiry: number | null;
  detail: string;
}

function parseUtcMidnight(isoDate: string): number | null {
  const match = ISO_DATE_RE.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const timestamp = Date.UTC(year, month - 1, day);
  const check = new Date(timestamp);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return timestamp;
}

/**
 * Evaluates a credential expiry date against `asOfDate` following demo_policy.json:
 * "Valid through the stated expiry date, inclusive. Missing expiry requires review."
 */
export function evaluateCredentialExpiry(
  expiresOn: string | null | undefined,
  asOfDate: string,
  credentialPresent = true,
): ExpiryEvaluation {
  if (!credentialPresent) {
    return {
      status: 'not_provided',
      daysUntilExpiry: null,
      detail: 'No credential record provided.',
    };
  }

  if (!expiresOn || expiresOn.trim().length === 0) {
    return {
      status: 'missing_expiry',
      daysUntilExpiry: null,
      detail: 'Expiry date is missing and requires staff review.',
    };
  }

  const expiryMs = parseUtcMidnight(expiresOn);
  const asOfMs = parseUtcMidnight(asOfDate);

  if (expiryMs === null || asOfMs === null) {
    return {
      status: 'missing_expiry',
      daysUntilExpiry: null,
      detail: `Unparseable expiry date "${expiresOn}"; staff review required.`,
    };
  }

  const daysUntilExpiry = Math.round((expiryMs - asOfMs) / MS_PER_DAY);

  if (daysUntilExpiry >= 0) {
    return {
      status: 'valid',
      daysUntilExpiry,
      detail:
        daysUntilExpiry === 0
          ? `Valid through ${expiresOn} (expires today, valid inclusively on ${asOfDate}).`
          : `Valid through ${expiresOn} (${daysUntilExpiry} days remaining as of ${asOfDate}).`,
    };
  }

  const daysExpired = Math.abs(daysUntilExpiry);
  return {
    status: 'expired',
    daysUntilExpiry,
    detail: `Expired on ${expiresOn} (${daysExpired} day${daysExpired === 1 ? '' : 's'} past ${asOfDate}).`,
  };
}
