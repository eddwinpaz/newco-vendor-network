import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from './testHarness.js';

describe('Critical Outcome 1: Own-vendor isolation and staff-only approval in API', () => {
  let ctx: TestContext | null = null;

  afterEach(() => {
    ctx?.cleanup();
    ctx = null;
  });

  it('prevents Vendor A from accessing Vendor B, verifying credentials, or approving any record', async () => {
    ctx = await createTestContext();
    const vendorAToken = await ctx.loginAs('vendorA');
    const vendorBToken = await ctx.loginAs('vendorB');
    const staffToken = await ctx.loginAs('staff');

    // Unauthenticated access rejected with 401
    await request(ctx.app).get('/api/vendors').expect(401);

    // Vendor A sees ONLY vendor-001 in list and ONLY VN-001 in fixtures
    const listA = await request(ctx.app)
      .get('/api/vendors')
      .set('Authorization', `Bearer ${vendorAToken}`)
      .expect(200);
    expect(listA.body.vendors.map((v: { id: string }) => v.id)).toEqual(['vendor-001']);

    const fixturesA = await request(ctx.app)
      .get('/api/fixtures/packets')
      .set('Authorization', `Bearer ${vendorAToken}`)
      .expect(200);
    expect(fixturesA.body.packets.map((p: { packet_id: string }) => p.packet_id)).toEqual([
      'VN-001',
    ]);

    // Vendor A CAN read own record (vendor-001)
    const ownDetail = await request(ctx.app)
      .get('/api/vendors/vendor-001')
      .set('Authorization', `Bearer ${vendorAToken}`)
      .expect(200);
    expect(ownDetail.body.vendor.id).toBe('vendor-001');
    const ownCredId = ownDetail.body.vendor.credentials[0].id as string;

    // Vendor A CANNOT read Vendor B's record (403)
    await request(ctx.app)
      .get('/api/vendors/vendor-002')
      .set('Authorization', `Bearer ${vendorAToken}`)
      .expect(403);

    // Vendor A CANNOT edit Vendor B's record (403)
    await request(ctx.app)
      .patch('/api/vendors/vendor-002')
      .set('Authorization', `Bearer ${vendorAToken}`)
      .send({ companyName: 'Hijacked LLC' })
      .expect(403);

    // Vendor A CANNOT submit intake targeting Vendor B (403)
    await request(ctx.app)
      .post('/api/vendors/intake')
      .set('Authorization', `Bearer ${vendorAToken}`)
      .send({
        vendorId: 'vendor-002',
        rawText: 'Malicious cross-vendor intake submission attempt for Harbor Island.',
      })
      .expect(403);

    // Vendor A CANNOT verify credentials (even their own) (403)
    await request(ctx.app)
      .post(`/api/vendors/vendor-001/credentials/${ownCredId}/verify`)
      .set('Authorization', `Bearer ${vendorAToken}`)
      .send({ verificationStatus: 'verified' })
      .expect(403);

    // Vendor A CANNOT approve their own record OR Vendor B's record (403)
    await request(ctx.app)
      .post('/api/vendors/vendor-001/approve')
      .set('Authorization', `Bearer ${vendorAToken}`)
      .expect(403);

    await request(ctx.app)
      .post('/api/vendors/vendor-002/approve')
      .set('Authorization', `Bearer ${vendorAToken}`)
      .expect(403);

    // Vendor A CANNOT reject, re-run AI, access Staff-only approved directory, or log staff corrections (403)
    await request(ctx.app)
      .post('/api/vendors/vendor-001/reject')
      .set('Authorization', `Bearer ${vendorAToken}`)
      .expect(403);

    await request(ctx.app)
      .post('/api/vendors/vendor-001/ai-rerun')
      .set('Authorization', `Bearer ${vendorAToken}`)
      .send({ promptVersion: 'v2' })
      .expect(403);

    await request(ctx.app)
      .get('/api/vendors/approved')
      .set('Authorization', `Bearer ${vendorAToken}`)
      .expect(403);

    await request(ctx.app)
      .post('/api/vendors/vendor-001/corrections')
      .set('Authorization', `Bearer ${vendorAToken}`)
      .send({
        fieldPath: 'companyName',
        originalSuggestion: 'a',
        correctedValue: 'b',
        sourceQuote: 'Tide HVAC',
        reason: 'Attempt by vendor',
      })
      .expect(403);

    // Vendor A CANNOT access vendor-003 (staff-submitted packet) either (403)
    await request(ctx.app)
      .get('/api/vendors/vendor-003')
      .set('Authorization', `Bearer ${vendorAToken}`)
      .expect(403);

    // Symmetry check: Vendor B cannot read Vendor A (403), while Staff can read both (200)
    await request(ctx.app)
      .get('/api/vendors/vendor-001')
      .set('Authorization', `Bearer ${vendorBToken}`)
      .expect(403);

    const staffList = await request(ctx.app)
      .get('/api/vendors')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    expect(staffList.body.vendors.map((v: { id: string }) => v.id).sort()).toEqual([
      'vendor-001',
      'vendor-002',
    ]);
  });
});
