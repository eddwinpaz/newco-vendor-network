import type { PricingItemInput } from '@newco/shared';
import { Quote } from 'lucide-react';
import { formatPricingHeadline, pricingBasisLabel } from '../utils/format.js';

export function PricingBasisCard({
  item,
  onCiteClick,
}: {
  item: PricingItemInput;
  onCiteClick?: (quote: string) => void;
}) {
  const isQuoteOnly = item.pricingBasis === 'quote_required';

  return (
    <div
      className="rounded-lg border p-3.5"
      style={{
        backgroundColor: 'var(--bg-subtle)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-[#12263a]">
              {item.serviceScope}
            </span>
            <span
              className="rounded px-1.5 py-0.5 font-mono-code text-[10px] font-semibold uppercase tracking-wider"
              style={{
                backgroundColor: isQuoteOnly ? '#eef2f6' : 'var(--accent-teal-soft)',
                color: isQuoteOnly ? '#4a5d6e' : 'var(--accent-teal)',
              }}
            >
              {pricingBasisLabel(item.pricingBasis)}
            </span>
          </div>
          <p className="mt-1 font-mono-code text-base font-semibold text-[#12263a]">
            {formatPricingHeadline(item)}
          </p>
        </div>

        {item.effectiveDate && (
          <span className="font-mono-code text-[11px] text-[#6f7f8f]">
            Eff. {item.effectiveDate}
          </span>
        )}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
        {item.minimumTerms && (
          <span className="rounded-md border border-[#e4ddd0] bg-white px-2 py-0.5 text-[#12263a]">
            Min: {item.minimumTerms}
          </span>
        )}
        {item.additionalFees && (
          <span className="rounded-md border border-[#e4ddd0] bg-white px-2 py-0.5 text-[#12263a]">
            Fee: {item.additionalFees}
          </span>
        )}
        {item.qualifiers && (
          <span className="rounded-md border border-[#e5bd73] bg-[#fef6e4] px-2 py-0.5 text-[#8f4707]">
            {item.qualifiers}
          </span>
        )}
      </div>

      {item.sourceQuote && (
        <div className="mt-2.5 flex items-start gap-1.5 border-t border-[#e4ddd0]/70 pt-2 text-[11px] text-[#506274]">
          <Quote className="mt-0.5 h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
          {onCiteClick ? (
            <button
              type="button"
              onClick={() => onCiteClick(item.sourceQuote)}
              className="text-left underline decoration-[#cfc6b5] underline-offset-2 hover:text-[#0e6659]"
            >
              “{item.sourceQuote}”
            </button>
          ) : (
            <span>“{item.sourceQuote}”</span>
          )}
        </div>
      )}
    </div>
  );
}
