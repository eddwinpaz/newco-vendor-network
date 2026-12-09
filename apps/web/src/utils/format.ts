import type { PricingBasis, PricingItemInput } from '@newco/shared';
import { ApiClientError } from '../api/client.js';

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseStrictUtcCalendarDate(isoDate: string): number | null {
  const match = ISO_DATE_RE.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ts = Date.UTC(year, month - 1, day);
  const check = new Date(ts);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return ts;
}

export function formatCents(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return '';
  const dollars = cents / 100;
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

export function pricingBasisLabel(basis: PricingBasis): string {
  switch (basis) {
    case 'hourly':
      return 'Hourly';
    case 'per_visit':
      return 'Per visit';
    case 'starting_at':
      return 'Starting at';
    case 'quote_required':
      return 'Quote required';
  }
}

export function formatPricingHeadline(item: PricingItemInput): string {
  if (item.pricingBasis === 'quote_required') {
    return 'Separate quote required';
  }
  const min = formatCents(item.amountMinCents);
  const max = formatCents(item.amountMaxCents);
  if (item.pricingBasis === 'starting_at') {
    return min ? `Starts at ${min}` : 'Starting at (amount pending)';
  }
  if (min && max) {
    return `${min}–${max} ${item.pricingBasis === 'hourly' ? '/ hr' : '/ visit'}`;
  }
  if (min) {
    return `${min} ${item.pricingBasis === 'hourly' ? '/ hr' : '/ visit'}`;
  }
  return 'Amount pending';
}

export function formatShortDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function computeExpiryClientNote(
  expiresOn: string | null | undefined,
  asOfDate: string,
): { status: 'valid' | 'expired' | 'missing'; label: string } {
  if (!expiresOn || !expiresOn.trim()) {
    return { status: 'missing', label: 'No expiry date — staff review required' };
  }
  const exp = parseStrictUtcCalendarDate(expiresOn);
  const ref = parseStrictUtcCalendarDate(asOfDate);
  if (exp === null || ref === null) {
    return {
      status: 'missing',
      label: `Invalid date "${expiresOn}" — staff review required`,
    };
  }
  const days = Math.round((exp - ref) / 86_400_000);
  if (days >= 0) {
    return {
      status: 'valid',
      label:
        days === 0
          ? `Valid through ${expiresOn} (expires today, valid inclusively)`
          : `Valid through ${expiresOn} (${days}d remaining as of ${asOfDate})`,
    };
  }
  return {
    status: 'expired',
    label: `Expired ${expiresOn} (${Math.abs(days)}d past ${asOfDate})`,
  };
}

export function formatApiError(err: unknown, fallback = 'Request failed.'): string {
  if (err instanceof ApiClientError) {
    if (Array.isArray(err.details) && err.details.length > 0) {
      const items = err.details
        .map((d) => {
          if (typeof d === 'string') return d;
          if (d && typeof d === 'object' && 'message' in d) {
            const path =
              'path' in d && typeof (d as { path?: unknown }).path === 'string'
                ? (d as { path: string }).path
                : '';
            const msg = String((d as { message: unknown }).message);
            return path ? `${path}: ${msg}` : msg;
          }
          return null;
        })
        .filter(Boolean);
      if (items.length > 0) return `${err.message} ${items.join(' • ')}`;
    }
    if (
      err.details &&
      typeof err.details === 'object' &&
      'blockers' in err.details &&
      Array.isArray((err.details as { blockers?: unknown }).blockers)
    ) {
      const blockers = (err.details as { blockers: string[] }).blockers;
      if (blockers.length > 0) return blockers.join(' • ');
    }
    return err.message;
  }
  return err instanceof Error ? err.message : fallback;
}
