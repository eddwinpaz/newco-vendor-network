import type Database from 'better-sqlite3';
import type { DemoPolicy, FixturePacket } from '@newco/shared';
import { FixtureExtractionProvider } from './ai/fixtureExtractionProvider.js';
import { GeminiExtractionProvider } from './ai/geminiExtractionProvider.js';
import { PolicyToolExecutor } from './ai/policyTool.js';
import { PromptRegistry } from './ai/promptRegistry.js';
import { AuthService } from './application/authService.js';
import { CorrectionService } from './application/correctionService.js';
import { VendorIntakeService } from './application/vendorIntakeService.js';
import { VendorReviewService } from './application/vendorReviewService.js';
import { ApprovalPolicyEngine } from './domain/approvalPolicyEngine.js';
import { PolicyAnchoredClock } from './domain/clock.js';
import type { IClock, IExtractionProvider } from './domain/ports.js';
import { ScryptPasswordHasher } from './infrastructure/auth/passwordHasher.js';
import { HmacSessionTokenService } from './infrastructure/auth/sessionTokenService.js';
import { openDatabase } from './infrastructure/db/database.js';
import {
  loadDemoPolicy,
  loadFixturePackets,
} from './infrastructure/db/fixturesLoader.js';
import { SqliteAiRunRepository } from './infrastructure/repositories/sqliteAiRunRepository.js';
import { SqliteCorrectionRepository } from './infrastructure/repositories/sqliteCorrectionRepository.js';
import { SqlitePolicyRepository } from './infrastructure/repositories/sqlitePolicyRepository.js';
import { SqliteUserRepository } from './infrastructure/repositories/sqliteUserRepository.js';
import { SqliteVendorRepository } from './infrastructure/repositories/sqliteVendorRepository.js';

export interface AppConfig {
  databasePath: string;
  sessionSecret: string;
  webOrigin: string;
  aiMode: 'fixture' | 'live';
  geminiApiKey?: string;
  geminiModel: string;
  asOfDateOverride?: string;
  clockOverride?: IClock;
  extractionProviderOverride?: IExtractionProvider;
}

export interface AppContainer {
  db: Database.Database;
  policy: DemoPolicy;
  fixturePackets: FixturePacket[];
  clock: IClock;
  promptRegistry: PromptRegistry;
  policyTool: PolicyToolExecutor;
  policyReader: SqlitePolicyRepository;
  policyEngine: ApprovalPolicyEngine;
  extractionProvider: IExtractionProvider;
  tokenService: HmacSessionTokenService;
  authService: AuthService;
  intakeService: VendorIntakeService;
  reviewService: VendorReviewService;
  correctionService: CorrectionService;
  vendorRepo: SqliteVendorRepository;
  aiRunRepo: SqliteAiRunRepository;
  correctionRepo: SqliteCorrectionRepository;
  close(): void;
}

export function createContainer(config: AppConfig): AppContainer {
  const policy = loadDemoPolicy();
  const fixturePackets = loadFixturePackets();
  const db = openDatabase(config.databasePath);

  const clock: IClock =
    config.clockOverride ??
    new PolicyAnchoredClock(config.asOfDateOverride || policy.as_of_date);

  const policyReader = new SqlitePolicyRepository(db, policy);
  const policyEngine = new ApprovalPolicyEngine(policyReader, clock);
  const promptRegistry = new PromptRegistry();
  const policyTool = new PolicyToolExecutor(policyReader, clock);

  const extractionProvider: IExtractionProvider =
    config.extractionProviderOverride ??
    (config.aiMode === 'live' && config.geminiApiKey
      ? new GeminiExtractionProvider(
          {
            apiKey: config.geminiApiKey,
            modelName: config.geminiModel,
          },
          policyTool,
          promptRegistry,
        )
      : new FixtureExtractionProvider(policyTool));

  const userRepo = new SqliteUserRepository(db);
  const vendorRepo = new SqliteVendorRepository(db);
  const aiRunRepo = new SqliteAiRunRepository(db);
  const correctionRepo = new SqliteCorrectionRepository(db);

  const passwordHasher = new ScryptPasswordHasher();
  const tokenService = new HmacSessionTokenService(config.sessionSecret);

  const authService = new AuthService(userRepo, passwordHasher, tokenService);
  const reviewService = new VendorReviewService(
    vendorRepo,
    aiRunRepo,
    correctionRepo,
    policyReader,
    policyEngine,
    clock,
    extractionProvider,
  );
  const intakeService = new VendorIntakeService(
    vendorRepo,
    aiRunRepo,
    policyReader,
    clock,
    extractionProvider,
    reviewService,
  );
  const correctionService = new CorrectionService(
    vendorRepo,
    aiRunRepo,
    correctionRepo,
    clock,
  );

  return {
    db,
    policy,
    fixturePackets,
    clock,
    promptRegistry,
    policyTool,
    policyReader,
    policyEngine,
    extractionProvider,
    tokenService,
    authService,
    intakeService,
    reviewService,
    correctionService,
    vendorRepo,
    aiRunRepo,
    correctionRepo,
    close() {
      db.close();
    },
  };
}
