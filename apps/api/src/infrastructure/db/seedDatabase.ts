import type Database from 'better-sqlite3';
import type { DemoPolicy, FixturePacket } from '@newco/shared';
import { FixtureExtractionProvider } from '../../ai/fixtureExtractionProvider.js';
import { PolicyToolExecutor } from '../../ai/policyTool.js';
import { VendorIntakeService } from '../../application/vendorIntakeService.js';
import { VendorReviewService } from '../../application/vendorReviewService.js';
import { ApprovalPolicyEngine } from '../../domain/approvalPolicyEngine.js';
import { PolicyAnchoredClock } from '../../domain/clock.js';
import { ScryptPasswordHasher } from '../auth/passwordHasher.js';
import { SqliteAiRunRepository } from '../repositories/sqliteAiRunRepository.js';
import { SqliteCorrectionRepository } from '../repositories/sqliteCorrectionRepository.js';
import { SqlitePolicyRepository } from '../repositories/sqlitePolicyRepository.js';
import { SqliteVendorRepository } from '../repositories/sqliteVendorRepository.js';

export interface DemoAccountSeed {
  id: string;
  email: string;
  password: string;
  name: string;
  role: 'vendor' | 'staff';
  vendorId: string | null;
  label: string;
}

export const DEMO_ACCOUNTS: DemoAccountSeed[] = [
  {
    id: 'user-vendor-a',
    email: 'taylor@tide-hvac.example',
    password: 'vendor-a-demo',
    name: 'Taylor Demo (Tide HVAC)',
    role: 'vendor',
    vendorId: 'vendor-001',
    label: 'Vendor A · Tide HVAC Demo LLC',
  },
  {
    id: 'user-vendor-b',
    email: 'alex@marsh-garden.example',
    password: 'vendor-b-demo',
    name: 'Alex Demo (Marsh Garden)',
    role: 'vendor',
    vendorId: 'vendor-002',
    label: 'Vendor B · Marsh Garden Demo',
  },
  {
    id: 'user-staff-1',
    email: 'reviewer@newco.example',
    password: 'staff-demo',
    name: 'Casey Harbor (NewCo Staff)',
    role: 'staff',
    vendorId: null,
    label: 'Staff Reviewer · Harbor Island Ops',
  },
];

/**
 * Idempotent database seed:
 * - Seeds service categories from demo_policy.json
 * - Seeds Vendor A, Vendor B, and Staff Reviewer demo accounts
 * - Seeds vendor-001 (VN-001) and vendor-002 (VN-002) as unverified AI-prepared drafts
 *   if they have not yet been seeded, keeping VN-003 ready as test/pasteable intake data.
 */
export async function seedDatabase(
  db: Database.Database,
  policy: DemoPolicy,
  packets: FixturePacket[],
): Promise<void> {
  const clock = new PolicyAnchoredClock(policy.as_of_date);
  const nowIso = clock.nowIso();
  const hasher = new ScryptPasswordHasher();

  const insertCategory = db.prepare(
    `INSERT OR IGNORE INTO service_categories (name, license_required, active)
     VALUES (?, ?, 1)`,
  );
  for (const cat of policy.service_categories) {
    const req = policy.license_required_categories.includes(cat) ? 1 : 0;
    insertCategory.run(cat, req);
  }

  const checkUser = db.prepare('SELECT 1 FROM users WHERE id = ?');
  const insertUser = db.prepare(
    `INSERT OR IGNORE INTO users (id, email, name, role, vendor_id, password_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const acct of DEMO_ACCOUNTS) {
    if (checkUser.get(acct.id)) continue;
    insertUser.run(
      acct.id,
      acct.email,
      acct.name,
      acct.role,
      acct.vendorId,
      hasher.hash(acct.password),
      nowIso,
    );
  }

  // Seed Vendor A (VN-001) and Vendor B (VN-002) starter unverified drafts if not yet present.
  const vendorRepo = new SqliteVendorRepository(db);
  const aiRunRepo = new SqliteAiRunRepository(db);
  const correctionRepo = new SqliteCorrectionRepository(db);
  const policyRepo = new SqlitePolicyRepository(db, policy);
  const policyEngine = new ApprovalPolicyEngine(policyRepo, clock);
  const toolExecutor = new PolicyToolExecutor(policyRepo, clock);
  const fixtureProvider = new FixtureExtractionProvider(toolExecutor);
  const reviewService = new VendorReviewService(
    vendorRepo,
    aiRunRepo,
    correctionRepo,
    policyRepo,
    policyEngine,
    clock,
    fixtureProvider,
  );
  const intakeService = new VendorIntakeService(
    vendorRepo,
    aiRunRepo,
    policyRepo,
    clock,
    fixtureProvider,
    reviewService,
  );

  const starterPackets: Array<{ account: DemoAccountSeed; packetId: string }> = [
    { account: DEMO_ACCOUNTS[0]!, packetId: 'VN-001' },
    { account: DEMO_ACCOUNTS[1]!, packetId: 'VN-002' },
  ];

  for (const { account, packetId } of starterPackets) {
    if (!account.vendorId) continue;
    const existing = vendorRepo.findSummaryById(account.vendorId);
    if (existing) continue;

    const fixture = packets.find((p) => p.packet_id === packetId);
    if (!fixture) continue;

    await intakeService.submitIntake(
      {
        id: account.id,
        email: account.email,
        name: account.name,
        role: account.role,
        vendorId: account.vendorId,
      },
      {
        vendorId: account.vendorId,
        packetId: fixture.packet_id,
        sourceType: fixture.source_type,
        rawText: fixture.text,
        promptVersion: 'v2',
        simulateAiFailure: false,
        manualOnly: false,
      },
    );
  }
}
