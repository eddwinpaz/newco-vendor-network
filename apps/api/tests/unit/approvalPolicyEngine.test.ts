import { describe, expect, it } from 'vitest';
import type { DemoPolicy, PricingItem, CredentialRecord } from '@newco/shared';
import { ApprovalPolicyEngine } from '../../src/domain/approvalPolicyEngine.js';
import { FixedClock } from '../../src/domain/clock.js';
import type { IPolicyReader } from '../../src/domain/ports.js';
import { loadDemoPolicy } from '../../src/infrastructure/db/fixturesLoader.js';

function createStubPolicyReader(policy: DemoPolicy): IPolicyReader {
  return {
    getPolicy: () => policy,
    getServiceCategories: () =>
      policy.service_categories.map((name) => ({
        name,
        licenseRequired: policy.license_required_categories.includes(name),
        active: true,
      })),
    isCategorySupported: (cat) =>
      Boolean(cat && policy.service_categories.includes(cat)),
    isLicenseRequired: (cat) =>
      Boolean(cat && policy.license_required_categories.includes(cat)),
  };
}

describe('ApprovalPolicyEngine', () => {
  const policy = loadDemoPolicy();
  const engine = new ApprovalPolicyEngine(
    createStubPolicyReader(policy),
    new FixedClock(policy.as_of_date),
  );

  const basePricing: PricingItem[] = [
    {
      id: 'p1',
      vendorId: 'v1',
      serviceScope: 'Emergency',
      pricingBasis: 'quote_required',
      amountMinCents: null,
      amountMaxCents: null,
      currency: 'USD',
      minimumTerms: null,
      additionalFees: null,
      qualifiers: 'Requires a separate quote',
      effectiveDate: null,
      sourceQuote: 'Requires a separate quote',
      sortOrder: 0,
    },
  ];

  const verifiedInsurance: CredentialRecord = {
    id: 'c-ins',
    vendorId: 'v1',
    credentialType: 'insurance',
    referenceId: 'DEMO-COI-001',
    claimedInText: null,
    expiresOn: '2027-03-31',
    evidenceSupplied: true,
    verificationStatus: 'verified',
    verifiedByUserId: 'staff-1',
    verifiedAt: '2026-12-08T12:00:00Z',
    verificationNote: 'Checked',
    sourceQuote: 'Insurance evidence DEMO-COI-001 expires March 31, 2027.',
  };

  it('passes Landscaping vendor with quote_required pricing and verified unexpired insurance (no license needed)', () => {
    const result = engine.evaluate({
      vendor: {
        companyName: 'Marsh Garden Demo',
        contactName: 'Alex Demo',
        contactEmail: 'alex@marsh-garden.example',
        contactPhone: '843-555-0102',
        serviceCategory: 'Landscaping',
        serviceAreas: ['Harbor Island'],
      },
      pricingItems: basePricing,
      credentials: [verifiedInsurance],
    });

    expect(result.eligible).toBe(true);
    expect(result.blockers).toHaveLength(0);
  });

  it('blocks approval when insurance evidence is supplied but not yet staff-verified', () => {
    const result = engine.evaluate({
      vendor: {
        companyName: 'Marsh Garden Demo',
        contactName: 'Alex Demo',
        contactEmail: 'alex@marsh-garden.example',
        contactPhone: null,
        serviceCategory: 'Landscaping',
        serviceAreas: ['Harbor Island'],
      },
      pricingItems: basePricing,
      credentials: [{ ...verifiedInsurance, verificationStatus: 'unverified' }],
    });

    expect(result.eligible).toBe(false);
    expect(result.blockers.some((b) => b.includes('receipt of reference is not staff verification'))).toBe(true);
  });

  it('blocks HVAC vendor lacking verified unexpired license', () => {
    const result = engine.evaluate({
      vendor: {
        companyName: 'Tide HVAC Demo LLC',
        contactName: 'Taylor Demo',
        contactEmail: 'taylor@tide-hvac.example',
        contactPhone: '843-555-0101',
        serviceCategory: 'HVAC',
        serviceAreas: ['Harbor Island', 'Mainland District'],
      },
      pricingItems: basePricing,
      credentials: [verifiedInsurance],
    });

    expect(result.eligible).toBe(false);
    expect(result.blockers.some((b) => b.includes('Missing required license'))).toBe(true);
  });

  it('blocks vendor that does not explicitly cover Harbor Island', () => {
    const result = engine.evaluate({
      vendor: {
        companyName: 'Mainland Only Cleaners',
        contactName: 'Pat Demo',
        contactEmail: 'pat@example.com',
        contactPhone: null,
        serviceCategory: 'Cleaning',
        serviceAreas: ['Mainland District'],
      },
      pricingItems: basePricing,
      credentials: [verifiedInsurance],
    });

    expect(result.eligible).toBe(false);
    expect(result.blockers.some((b) => b.includes('Harbor Island'))).toBe(true);
  });
});
