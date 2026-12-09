import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import type { IExtractionProvider } from '../../src/domain/ports.js';
import { AiProviderError } from '../../src/domain/errors.js';
import { createTestContext, type TestContext } from './testHarness.js';

describe('AI Failure Fallback & Demonstrated v1 -> v2 Reviewer Correction Learning', () => {
  let ctx: TestContext | null = null;

  afterEach(() => {
    ctx?.cleanup();
    ctx = null;
  });

  it('keeps manual intake and review fully usable when the AI provider fails', async () => {
    const failingProvider: IExtractionProvider = {
      executionMode: 'live_model',
      modelName: 'mock-failing-model',
      async extract() {
        throw new AiProviderError('Upstream Gemini quota exceeded');
      },
    };

    ctx = await createTestContext({ extractionProviderOverride: failingProvider });
    const staffToken = await ctx.loginAs('staff');

    const intakeRes = await request(ctx.app)
      .post('/api/vendors/intake')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        vendorId: 'vendor-manual-1',
        packetId: 'VN-MAN-01',
        sourceType: 'phone note',
        rawText: 'Harbor Paint Demo. Contact Sam Demo, sam@paint.example. Cleaning on Harbor Island.',
        promptVersion: 'v2',
      })
      .expect(201);

    expect(intakeRes.body.aiFallback).toBe(true);
    expect(intakeRes.body.aiRun.status).toBe('failed');
    expect(intakeRes.body.vendor.packets[0].packetId).toBe('VN-MAN-01');

    // Staff manually enters fields and saves cleanly despite AI failure
    const manualSave = await request(ctx.app)
      .patch('/api/vendors/vendor-manual-1')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        companyName: 'Harbor Paint Demo',
        contactName: 'Sam Demo',
        contactEmail: 'sam@paint.example',
        serviceCategory: 'Cleaning',
        serviceAreas: ['Harbor Island'],
        pricingItems: [
          {
            serviceScope: 'Initial estimate',
            pricingBasis: 'quote_required',
            amountMinCents: null,
            amountMaxCents: null,
            currency: 'USD',
            qualifiers: 'Walkthrough quote required',
            sourceQuote: 'Manual intake entry',
          },
        ],
      })
      .expect(200);

    expect(manualSave.body.vendor.companyName).toBe('Harbor Paint Demo');
    expect(manualSave.body.vendor.pricingItems[0].pricingBasis).toBe('quote_required');
  });

  it('persists reviewer correction and proves v1 -> v2 before/after improvement on VN-003', async () => {
    ctx = await createTestContext();
    const staffToken = await ctx.loginAs('staff');
    const vn3 = ctx.container.fixturePackets.find((p) => p.packet_id === 'VN-003')!;

    // Step 1: Run VN-003 with v1 baseline prompt
    const v1Intake = await request(ctx.app)
      .post('/api/vendors/intake')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        vendorId: 'vendor-003',
        packetId: vn3.packet_id,
        sourceType: vn3.source_type,
        rawText: vn3.text,
        promptVersion: 'v1',
      })
      .expect(201);

    const v1Run = v1Intake.body.aiRun;
    expect(v1Run.promptVersion).toBe('v1');
    expect(v1Run.executionMode).toBe('simulated_fixture');
    // v1 misses explicit self-attestation conflict and drops walkthrough qualifier
    expect(
      v1Run.proposedDraft.flags.some(
        (f: { code: string }) => f.code === 'INSURANCE_CLAIM_CONFLICT',
      ),
    ).toBe(false);
    expect(v1Run.proposedDraft.pricingItems[0].amountMaxCents).toBeNull();

    // Step 2: Staff logs a verified correction with all required audit fields
    const corrRes = await request(ctx.app)
      .post('/api/vendors/vendor-003/corrections')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        aiRunId: v1Run.id,
        fieldPath: 'credentials.insurance + pricingItems[0]',
        originalSuggestion: {
          pricing: v1Run.proposedDraft.pricingItems[0],
          flags: v1Run.proposedDraft.flags,
        },
        correctedValue: {
          pricingRange: '$290-$420 per visit; final price only after walkthrough',
          insuranceConflict: 'Claim "We are fully insured" conflicts with DEMO-COI-003 expired 2026-11-30',
        },
        sourceQuote:
          'Typical clean estimated $290-$420 per visit, final price only after walkthrough... We are fully insured. Attached synthetic insurance record DEMO-COI-003 says expires November 30, 2026.',
        reason:
          'v1 accepted "We are fully insured" without flagging expired DEMO-COI-003 and truncated the $290-$420 range and walkthrough qualifier.',
      })
      .expect(201);

    expect(corrRes.body.correction.actorName).toBe('Casey Harbor (NewCo Staff)');
    expect(corrRes.body.correction.createdAt).toBeTruthy();

    // Step 3: Re-run the exact same VN-003 packet using prompt v2
    const v2Res = await request(ctx.app)
      .post('/api/vendors/vendor-003/ai-rerun')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ promptVersion: 'v2', applyToDraft: true })
      .expect(200);

    const v2Run = v2Res.body.aiRun;
    expect(v2Run.promptVersion).toBe('v2');
    expect(v2Run.toolCalls.length).toBeGreaterThan(0);
    expect(v2Run.toolCalls[0].toolName).toBe('check_policy_and_credentials');
    expect(
      v2Run.proposedDraft.flags.some(
        (f: { code: string; severity: string }) =>
          f.code === 'INSURANCE_CLAIM_CONFLICT' && f.severity === 'conflict',
      ),
    ).toBe(true);
    expect(v2Run.proposedDraft.pricingItems[0].amountMinCents).toBe(29000);
    expect(v2Run.proposedDraft.pricingItems[0].amountMaxCents).toBe(42000);
    expect(v2Run.proposedDraft.pricingItems[0].qualifiers.toLowerCase()).toContain(
      'final price only after walkthrough',
    );
    expect(v2Res.body.vendor.corrections).toHaveLength(1);
  });
});
