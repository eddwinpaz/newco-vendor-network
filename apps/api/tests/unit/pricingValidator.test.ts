import { describe, expect, it } from 'vitest';
import { PricingValidator } from '../../src/domain/pricingValidator.js';

describe('PricingValidator', () => {
  const validator = new PricingValidator();

  it('accepts hourly, per_visit range, starting_at, and quote_required items', () => {
    const res = validator.validateAll([
      {
        serviceScope: 'Standard labor',
        pricingBasis: 'hourly',
        amountMinCents: 17500,
        amountMaxCents: null,
        currency: 'USD',
        minimumTerms: 'minimum one hour',
        additionalFees: 'plus $65 callout per visit',
        qualifiers: null,
        effectiveDate: '2026-12-01',
        sourceQuote: 'Standard labor $175 per hour, minimum one hour, plus $65 callout per visit.',
      },
      {
        serviceScope: 'Typical clean',
        pricingBasis: 'per_visit',
        amountMinCents: 29000,
        amountMaxCents: 42000,
        currency: 'USD',
        minimumTerms: 'no stated minimum',
        additionalFees: null,
        qualifiers: 'final price only after walkthrough; supplies included',
        effectiveDate: null,
        sourceQuote: 'Typical clean estimated $290-$420 per visit, final price only after walkthrough.',
      },
      {
        serviceScope: 'Emergency rates',
        pricingBasis: 'quote_required',
        amountMinCents: null,
        amountMaxCents: null,
        currency: 'USD',
        minimumTerms: null,
        additionalFees: null,
        qualifiers: 'Requires a separate quote',
        effectiveDate: '2026-12-01',
        sourceQuote: 'Emergency rates require a separate quote.',
      },
    ]);

    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
  });

  it('rejects invented amounts on quote_required items', () => {
    const res = validator.validateItem({
      serviceScope: 'Emergency rates',
      pricingBasis: 'quote_required',
      amountMinCents: 25000,
      amountMaxCents: null,
      currency: 'USD',
      minimumTerms: null,
      additionalFees: null,
      qualifiers: null,
      effectiveDate: null,
      sourceQuote: 'Emergency rates require a separate quote.',
    });

    expect(res.valid).toBe(false);
    expect(res.errors[0]).toContain('must not invent a numeric amount');
  });

  it('rejects inverted price ranges and missing amounts on non-quote items', () => {
    const inverted = validator.validateItem({
      serviceScope: 'Typical clean',
      pricingBasis: 'per_visit',
      amountMinCents: 42000,
      amountMaxCents: 29000,
      currency: 'USD',
      minimumTerms: null,
      additionalFees: null,
      qualifiers: null,
      effectiveDate: null,
      sourceQuote: '',
    });
    expect(inverted.valid).toBe(false);

    const missing = validator.validateItem({
      serviceScope: 'Standard labor',
      pricingBasis: 'hourly',
      amountMinCents: null,
      amountMaxCents: null,
      currency: 'USD',
      minimumTerms: null,
      additionalFees: null,
      qualifiers: null,
      effectiveDate: null,
      sourceQuote: '',
    });
    expect(missing.valid).toBe(false);
  });
});
