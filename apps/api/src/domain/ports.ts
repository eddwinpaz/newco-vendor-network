import type {
  AiDraftProposal,
  AiRunRecord,
  CredentialRecord,
  DemoPolicy,
  DraftCredentialProposal,
  ExecutionMode,
  PricingItem,
  PricingItemInput,
  PromptVersion,
  ReviewerCorrection,
  Role,
  ServiceCategoryConfig,
  SessionUser,
  ToolCallTrace,
  VendorPacketRecord,
  VendorStatus,
  VendorSummary,
  VerificationStatus,
} from '@newco/shared';

export interface IClock {
  /** Calendar date in ISO YYYY-MM-DD format used for policy & expiry evaluation. */
  asOfDate(): string;
  /** Current ISO timestamp for audit logs. */
  nowIso(): string;
}

export interface IPolicyReader {
  getPolicy(): DemoPolicy;
  getServiceCategories(): ServiceCategoryConfig[];
  isCategorySupported(category: string | null | undefined): boolean;
  isLicenseRequired(category: string | null | undefined): boolean;
}

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  vendorId: string | null;
  passwordHash: string;
}

export interface IUserRepository {
  findByEmail(email: string): StoredUser | null;
  findById(id: string): StoredUser | null;
  listDemoUsers(): SessionUser[];
}

export interface UpsertVendorFields {
  companyName?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  preferredLanguage?: string | null;
  serviceCategory?: string | null;
  serviceAreas?: string[];
  coversTargetArea?: boolean;
  availabilityRegular?: string | null;
  availabilityEmergency?: string | null;
  w9Received?: boolean;
  agreementAccepted?: boolean;
  status?: VendorStatus;
}

export interface IVendorRepository {
  runInTransaction<T>(fn: () => T): T;
  findSummaryById(id: string): VendorSummary | null;
  listAllSummaries(): VendorSummary[];
  listByOwnerUserId(ownerUserId: string, boundVendorId?: string | null): VendorSummary[];
  listApprovedSummaries(): VendorSummary[];
  createVendor(input: {
    id: string;
    ownerUserId: string | null;
    nowIso: string;
    fields?: UpsertVendorFields;
  }): VendorSummary;
  updateVendorFields(
    id: string,
    fields: UpsertVendorFields,
    nowIso: string,
  ): VendorSummary;
  markApproved(id: string, staffUserId: string, nowIso: string): VendorSummary;
  markRejected(id: string, nowIso: string): VendorSummary;

  addPacket(input: {
    id: string;
    vendorId: string;
    packetId: string;
    sourceType: string;
    rawText: string;
    submittedByUserId: string;
    createdAt: string;
  }): VendorPacketRecord;
  listPackets(vendorId: string): VendorPacketRecord[];
  findPacketById(packetDbId: string): VendorPacketRecord | null;

  replacePricingItems(vendorId: string, items: PricingItemInput[]): PricingItem[];
  listPricingItems(vendorId: string): PricingItem[];

  replaceDraftCredentials(
    vendorId: string,
    credentials: DraftCredentialProposal[],
  ): CredentialRecord[];
  listCredentials(vendorId: string): CredentialRecord[];
  findCredentialById(credentialId: string): CredentialRecord | null;
  updateCredentialVerification(input: {
    credentialId: string;
    verificationStatus: VerificationStatus;
    verifiedByUserId: string | null;
    verifiedAt: string | null;
    verificationNote: string | null;
  }): CredentialRecord;
}

export interface IAiRunRepository {
  saveRun(run: AiRunRecord): AiRunRecord;
  listByVendorId(vendorId: string): AiRunRecord[];
  findById(runId: string): AiRunRecord | null;
}

export interface ICorrectionRepository {
  saveCorrection(correction: ReviewerCorrection): ReviewerCorrection;
  listByVendorId(vendorId: string): ReviewerCorrection[];
}

export interface ISessionTokenService {
  sign(user: SessionUser): string;
  verify(token: string): SessionUser | null;
}

export interface IPasswordHasher {
  hash(plain: string): string;
  verify(plain: string, storedHash: string): boolean;
}

export interface ExtractionRequest {
  packetId: string;
  sourceType: string;
  rawText: string;
  promptVersion: PromptVersion;
}

export interface ExtractionProviderResult {
  executionMode: ExecutionMode;
  modelName: string;
  promptVersion: PromptVersion;
  toolCalls: ToolCallTrace[];
  proposedDraft: AiDraftProposal;
  durationMs: number;
}

export interface IExtractionProvider {
  readonly executionMode: ExecutionMode;
  readonly modelName: string;
  extract(request: ExtractionRequest): Promise<ExtractionProviderResult>;
}
