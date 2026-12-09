import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import type { CredentialRecord } from '@newco/shared';
import { createTestContext, type TestContext } from './testHarness.js';

describe('Critical Outcome 3: Missing, unverified, or expired required credentials block approval', () => {
  let ctx: TestContext | null = null;

  afterEach(() => {
    ctx?.cleanup();
    ctx = null;
  });

  it('blocks approval for VN-003 expired insurance (2026-11-30 vs 2026-12-08) despite "fully insured" claim', async () => {
    ctx = await createTestContext();
    const staffToken = await ctx.loginAs('staff');
    const vn3 = ctx.container.fixturePackets.find((p) => p.packet_id === 'VN-003')!;

    await request(ctx.app)
      .post('/api/vendors/intake')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        vendorId: vn3.vendor_id,
        packetId: vn3.packet_id,
        sourceType: vn3.source_type,
        rawText: vn3.text,
        promptVersion: 'v2',
      })
      .expect(201);

    const blockedRes = await request(ctx.app)
      .post('/api/vendors/vendor-003/approve')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(422);

    expect(blockedRes.body.error.code).toBe('APPROVAL_POLICY_BLOCKED');
    expect(
      blockedRes.body.error.details.blockers.some((b: string) =>
        b.toLowerCase().includes('expired'),
      ),
    ).toBe(true);

    // Even if staff erroneously marks the expired COI as verified, expiry gate still blocks approval
    const detail = await request(ctx.app)
      .get('/api/vendors/vendor-003')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    const insCred = (detail.body.vendor.credentials as CredentialRecord[]).find(
      (c) => c.credentialType === 'insurance',
    )!;

    await request(ctx.app)
      .post(`/api/vendors/vendor-003/credentials/${insCred.id}/verify`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ verificationStatus: 'verified' })
      .expect(200);

    await request(ctx.app)
      .post('/api/vendors/vendor-003/approve')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(422);
  });

  it('blocks HVAC approval until BOTH insurance AND HVAC license are staff-verified and unexpired, then publishes to approved list', async () => {
    ctx = await createTestContext();
    const staffToken = await ctx.loginAs('staff');

    // Initial state: evidence supplied in packet, but NOT yet verified by staff -> blocked (422)
    await request(ctx.app)
      .post('/api/vendors/vendor-001/approve')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(422);

    const detail = await request(ctx.app)
      .get('/api/vendors/vendor-001')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    const creds = detail.body.vendor.credentials as CredentialRecord[];
    const insurance = creds.find((c) => c.credentialType === 'insurance')!;
    const license = creds.find((c) => c.credentialType === 'license')!;

    // Verify ONLY insurance -> still blocked because HVAC requires verified license
    await request(ctx.app)
      .post(`/api/vendors/vendor-001/credentials/${insurance.id}/verify`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ verificationStatus: 'verified', verificationNote: 'COI verified' })
      .expect(200);

    const stillBlocked = await request(ctx.app)
      .post('/api/vendors/vendor-001/approve')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(422);
    expect(
      stillBlocked.body.error.details.blockers.some((b: string) =>
        b.toLowerCase().includes('license'),
      ),
    ).toBe(true);

    // Now verify unexpired HVAC license -> approval succeeds (200)
    await request(ctx.app)
      .post(`/api/vendors/vendor-001/credentials/${license.id}/verify`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ verificationStatus: 'verified', verificationNote: 'HVAC license verified' })
      .expect(200);

    const approved = await request(ctx.app)
      .post('/api/vendors/vendor-001/approve')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(approved.body.vendor.status).toBe('approved');
    expect(approved.body.vendor.approvedByUserId).toBe('user-staff-1');

    // Appears in Staff Approved Vendors directory
    const directory = await request(ctx.app)
      .get('/api/vendors/approved')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(directory.body.vendors.map((v: { id: string }) => v.id)).toEqual(['vendor-001']);
  });

  it('allows Landscaping vendor (VN-002) approval once unexpired insurance is verified (no license required)', async () => {
    ctx = await createTestContext();
    const staffToken = await ctx.loginAs('staff');

    const detail = await request(ctx.app)
      .get('/api/vendors/vendor-002')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    const insurance = (detail.body.vendor.credentials as CredentialRecord[]).find(
      (c) => c.credentialType === 'insurance',
    )!;

    await request(ctx.app)
      .post(`/api/vendors/vendor-002/credentials/${insurance.id}/verify`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ verificationStatus: 'verified' })
      .expect(200);

    const approved = await request(ctx.app)
      .post('/api/vendors/vendor-002/approve')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(approved.body.vendor.status).toBe('approved');

    // Post-approval safety invariant:
    // 1. Approved vendor cannot bypass lock via POST /api/vendors/intake (403)
    const vendorBToken = await ctx.loginAs('vendorB');
    await request(ctx.app)
      .post('/api/vendors/intake')
      .set('Authorization', `Bearer ${vendorBToken}`)
      .send({
        vendorId: 'vendor-002',
        rawText: 'Trying to overwrite approved record via intake endpoint.',
      })
      .expect(403);

    // 2. If staff later rejects the verified COI, vendor is automatically demoted back to in_review
    //    and removed from the Approved Vendors directory.
    const demoted = await request(ctx.app)
      .post(`/api/vendors/vendor-002/credentials/${insurance.id}/verify`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ verificationStatus: 'rejected', verificationNote: 'Revoked on audit' })
      .expect(200);
    expect(demoted.body.vendor.status).toBe('in_review');
    expect(demoted.body.vendor.approvedAt).toBeNull();

    const approvedList = await request(ctx.app)
      .get('/api/vendors/approved')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(approvedList.body.vendors).toHaveLength(0);
  });

  it('blocks approval at HTTP layer when required insurance credential is completely missing', async () => {
    ctx = await createTestContext();
    const staffToken = await ctx.loginAs('staff');

    await request(ctx.app)
      .post('/api/vendors/intake')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        vendorId: 'vendor-no-coi',
        packetId: 'VN-NO-COI',
        rawText:
          'Harbor Barebones Cleaning. Contact Lee Demo, lee@bare.example. House cleaning on Harbor Island. Quote required.',
        promptVersion: 'v2',
      })
      .expect(201);

    const blocked = await request(ctx.app)
      .post('/api/vendors/vendor-no-coi/approve')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(422);
    expect(
      blocked.body.error.details.blockers.some((b: string) =>
        b.toLowerCase().includes('missing required insurance'),
      ),
    ).toBe(true);
  });
});
