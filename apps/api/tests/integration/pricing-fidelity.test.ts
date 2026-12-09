import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import type { PricingItem } from '@newco/shared';
import { createTestContext, type TestContext } from './testHarness.js';

describe('Critical Outcome 2: Pricing basis, qualifiers, minimums, fees & source survive extraction and saving', () => {
  let ctx: TestContext | null = null;

  afterEach(() => {
    ctx?.cleanup();
    ctx = null;
  });

  it('preserves hourly + callout + min + separate quote (VN-001), starting_at + monthly min (VN-002), and estimated range + walkthrough qualifier (VN-003)', async () => {
    ctx = await createTestContext();
    const staffToken = await ctx.loginAs('staff');

    // VN-001 (seeded Tide HVAC)
    const vn1Res = await request(ctx.app)
      .get('/api/vendors/vendor-001')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    const vn1Pricing = vn1Res.body.vendor.pricingItems as PricingItem[];

    const hourly = vn1Pricing.find((p) => p.pricingBasis === 'hourly');
    const callout = vn1Pricing.find((p) => p.pricingBasis === 'per_visit');
    const emergency = vn1Pricing.find((p) => p.pricingBasis === 'quote_required');

    expect(hourly).toBeDefined();
    expect(hourly?.amountMinCents).toBe(17500);
    expect(hourly?.minimumTerms?.toLowerCase()).toContain('minimum one hour');
    expect(hourly?.additionalFees?.toLowerCase()).toContain('$65 callout');
    expect(hourly?.effectiveDate).toBe('2026-12-01');
    expect(hourly?.sourceQuote).toContain('$175 per hour');

    expect(callout).toBeDefined();
    expect(callout?.amountMinCents).toBe(6500);

    expect(emergency).toBeDefined();
    expect(emergency?.amountMinCents).toBeNull();
    expect(emergency?.amountMaxCents).toBeNull();
    expect(emergency?.sourceQuote).toContain('Emergency rates require a separate quote');

    // VN-002 (seeded Marsh Garden)
    const vn2Res = await request(ctx.app)
      .get('/api/vendors/vendor-002')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    const vn2Pricing = vn2Res.body.vendor.pricingItems as PricingItem[];

    const startingAt = vn2Pricing.find((p) => p.pricingBasis === 'starting_at');
    const irrigation = vn2Pricing.find((p) => p.pricingBasis === 'quote_required');

    expect(startingAt).toBeDefined();
    expect(startingAt?.amountMinCents).toBe(9500);
    expect(startingAt?.minimumTerms?.toLowerCase()).toContain('minimum two visits per month');
    expect(startingAt?.sourceQuote).toContain('starts at $95 per visit');

    expect(irrigation).toBeDefined();
    expect(irrigation?.amountMinCents).toBeNull();
    expect(irrigation?.amountMaxCents).toBeNull();

    // VN-003 (submit Island Clean via intake with v2)
    const vn3Fixture = ctx.container.fixturePackets.find((p) => p.packet_id === 'VN-003')!;
    const intakeRes = await request(ctx.app)
      .post('/api/vendors/intake')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        vendorId: vn3Fixture.vendor_id,
        packetId: vn3Fixture.packet_id,
        sourceType: vn3Fixture.source_type,
        rawText: vn3Fixture.text,
        promptVersion: 'v2',
      })
      .expect(201);

    const vn3Id = intakeRes.body.vendor.id as string;

    // Re-read fresh from SQLite to confirm persistence across reads
    const reloaded = await request(ctx.app)
      .get(`/api/vendors/${vn3Id}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    const cleanPricing = reloaded.body.vendor.pricingItems[0] as PricingItem;
    expect(cleanPricing.pricingBasis).toBe('per_visit');
    expect(cleanPricing.amountMinCents).toBe(29000);
    expect(cleanPricing.amountMaxCents).toBe(42000);
    expect(cleanPricing.qualifiers?.toLowerCase()).toContain('final price only after walkthrough');
    expect(cleanPricing.qualifiers?.toLowerCase()).toContain('supplies included');
    expect(cleanPricing.sourceQuote).toContain('$290-$420 per visit');

    // API rejects attempts to invent a dollar amount on a quote_required item
    await request(ctx.app)
      .patch(`/api/vendors/${vn3Id}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        pricingItems: [
          {
            serviceScope: 'Deep clean',
            pricingBasis: 'quote_required',
            amountMinCents: 35000,
            amountMaxCents: null,
            currency: 'USD',
            sourceQuote: 'quote required',
          },
        ],
      })
      .expect(400);
  });
});
