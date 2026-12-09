import { z } from 'zod';
import { ApprovalGateResultSchema } from './policy.js';

export const VendorStatusSchema = z.enum(['draft', 'in_review', 'approved', 'rejected']);
export type VendorStatus = z.infer<typeof VendorStatusSchema>;

export const PricingBasisSchema = z.enum([
  'hourly',
  'per_visit',
  'starting_at',
  'quote_required',
]);
export type PricingBasis = z.infer<typeof PricingBasisSchema>;

export const CredentialTypeSchema = z.enum(['insurance', 'license']);
export type CredentialType = z.infer<typeof CredentialTypeSchema>;

export const VerificationStatusSchema = z.enum(['unverified', 'verified', 'rejected']);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const PromptVersionSchema = z.enum(['v1', 'v2']);
export type PromptVersion = z.infer<typeof PromptVersionSchema>;

export const ExecutionModeSchema = z.enum(['live_model', 'simulated_fixture']);
export type ExecutionMode = z.infer<typeof ExecutionModeSchema>;

export const FlagSeveritySchema = z.enum(['conflict', 'missing', 'warning']);
export type FlagSeverity = z.infer<typeof FlagSeveritySchema>;

export const PricingItemInputSchema = z.object({
  id: z.string().optional(),
  serviceScope: z.string().min(1, 'Service scope is required'),
  pricingBasis: PricingBasisSchema,
  amountMinCents: z.number().int().nonnegative().nullable().default(null),
  amountMaxCents: z.number().int().nonnegative().nullable().default(null),
  currency: z.string().default('USD'),
  minimumTerms: z.string().nullable().default(null),
  additionalFees: z.string().nullable().default(null),
  qualifiers: z.string().nullable().default(null),
  effectiveDate: z.string().nullable().default(null),
  sourceQuote: z.string().default(''),
});
export type PricingItemInput = z.infer<typeof PricingItemInputSchema>;

export const PricingItemSchema = PricingItemInputSchema.extend({
  id: z.string(),
  vendorId: z.string(),
  sortOrder: z.number().int().default(0),
});
export type PricingItem = z.infer<typeof PricingItemSchema>;

export const DraftCredentialProposalSchema = z.object({
  credentialType: CredentialTypeSchema,
  referenceId: z.string().nullable().default(null),
  claimedInText: z.string().nullable().default(null),
  expiresOn: z.string().nullable().default(null),
  evidenceSupplied: z.boolean().default(false),
  sourceQuote: z.string().default(''),
});
export type DraftCredentialProposal = z.infer<typeof DraftCredentialProposalSchema>;

export const CredentialRecordSchema = DraftCredentialProposalSchema.extend({
  id: z.string(),
  vendorId: z.string(),
  verificationStatus: VerificationStatusSchema,
  verifiedByUserId: z.string().nullable(),
  verifiedByName: z.string().nullable().optional(),
  verifiedAt: z.string().nullable(),
  verificationNote: z.string().nullable(),
});
export type CredentialRecord = z.infer<typeof CredentialRecordSchema>;

export const FieldCitationSchema = z.object({
  fieldPath: z.string(),
  quote: z.string(),
});
export type FieldCitation = z.infer<typeof FieldCitationSchema>;

export const ExtractionFlagSchema = z.object({
  code: z.string(),
  severity: FlagSeveritySchema,
  fieldPath: z.string(),
  message: z.string(),
  evidenceQuotes: z.array(z.string()).default([]),
});
export type ExtractionFlag = z.infer<typeof ExtractionFlagSchema>;

export const AiDraftProposalSchema = z.object({
  companyName: z.string().nullable().default(null),
  contactName: z.string().nullable().default(null),
  contactEmail: z.string().nullable().default(null),
  contactPhone: z.string().nullable().default(null),
  preferredLanguage: z.string().nullable().default(null),
  serviceCategory: z.string().nullable().default(null),
  serviceAreas: z.array(z.string()).default([]),
  availabilityRegular: z.string().nullable().default(null),
  availabilityEmergency: z.string().nullable().default(null),
  w9Received: z.boolean().default(false),
  agreementAccepted: z.boolean().default(false),
  pricingItems: z.array(PricingItemInputSchema).default([]),
  credentials: z.array(DraftCredentialProposalSchema).default([]),
  citations: z.array(FieldCitationSchema).default([]),
  flags: z.array(ExtractionFlagSchema).default([]),
  summaryNote: z.string().default(''),
});
export type AiDraftProposal = z.infer<typeof AiDraftProposalSchema>;

export const ToolCallTraceSchema = z.object({
  toolName: z.string(),
  arguments: z.record(z.unknown()),
  result: z.record(z.unknown()),
  durationMs: z.number().nonnegative(),
});
export type ToolCallTrace = z.infer<typeof ToolCallTraceSchema>;

export const AiRunRecordSchema = z.object({
  id: z.string(),
  vendorId: z.string(),
  packetDbId: z.string(),
  executionMode: ExecutionModeSchema,
  modelName: z.string(),
  promptVersion: PromptVersionSchema,
  status: z.enum(['succeeded', 'failed']),
  errorMessage: z.string().nullable(),
  toolCalls: z.array(ToolCallTraceSchema),
  proposedDraft: AiDraftProposalSchema.nullable(),
  durationMs: z.number().nonnegative(),
  createdByUserId: z.string(),
  createdAt: z.string(),
});
export type AiRunRecord = z.infer<typeof AiRunRecordSchema>;

export const VendorPacketRecordSchema = z.object({
  id: z.string(),
  vendorId: z.string(),
  packetId: z.string(),
  sourceType: z.string(),
  rawText: z.string(),
  submittedByUserId: z.string(),
  createdAt: z.string(),
});
export type VendorPacketRecord = z.infer<typeof VendorPacketRecordSchema>;

export const ReviewerCorrectionSchema = z.object({
  id: z.string(),
  vendorId: z.string(),
  aiRunId: z.string().nullable(),
  fieldPath: z.string(),
  originalSuggestion: z.unknown(),
  correctedValue: z.unknown(),
  sourceQuote: z.string(),
  reason: z.string(),
  actorUserId: z.string(),
  actorName: z.string(),
  createdAt: z.string(),
});
export type ReviewerCorrection = z.infer<typeof ReviewerCorrectionSchema>;

export const VendorSummarySchema = z.object({
  id: z.string(),
  ownerUserId: z.string().nullable(),
  companyName: z.string().nullable(),
  contactName: z.string().nullable(),
  contactEmail: z.string().nullable(),
  contactPhone: z.string().nullable(),
  preferredLanguage: z.string().nullable(),
  serviceCategory: z.string().nullable(),
  serviceAreas: z.array(z.string()),
  coversTargetArea: z.boolean(),
  availabilityRegular: z.string().nullable(),
  availabilityEmergency: z.string().nullable(),
  w9Received: z.boolean(),
  agreementAccepted: z.boolean(),
  status: VendorStatusSchema,
  approvedByUserId: z.string().nullable(),
  approvedByName: z.string().nullable().optional(),
  approvedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  latestPacketId: z.string().nullable().optional(),
  flagCount: z.number().int().optional(),
  conflictCount: z.number().int().optional(),
});
export type VendorSummary = z.infer<typeof VendorSummarySchema>;

export const VendorDetailSchema = VendorSummarySchema.extend({
  packets: z.array(VendorPacketRecordSchema),
  pricingItems: z.array(PricingItemSchema),
  credentials: z.array(CredentialRecordSchema),
  aiRuns: z.array(AiRunRecordSchema),
  corrections: z.array(ReviewerCorrectionSchema),
  approvalGate: ApprovalGateResultSchema,
});
export type VendorDetail = z.infer<typeof VendorDetailSchema>;

export const IntakeRequestSchema = z.object({
  vendorId: z.string().trim().min(1).optional(),
  packetId: z.string().trim().min(1).max(64).optional(),
  sourceType: z.string().trim().min(1).max(120).default('vendor intake submission'),
  rawText: z.string().trim().min(10, 'Please paste at least 10 characters of vendor packet text'),
  promptVersion: PromptVersionSchema.default('v2'),
  simulateAiFailure: z.boolean().default(false),
  manualOnly: z.boolean().default(false),
});
export type IntakeRequest = z.infer<typeof IntakeRequestSchema>;

export const UpdateVendorFieldsRequestSchema = z.object({
  companyName: z.string().trim().nullable().optional(),
  contactName: z.string().trim().nullable().optional(),
  contactEmail: z
    .string()
    .trim()
    .refine(
      (val) => val === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      'Please enter a valid contact email address',
    )
    .nullable()
    .optional(),
  contactPhone: z.string().trim().nullable().optional(),
  preferredLanguage: z.string().trim().nullable().optional(),
  serviceCategory: z.string().trim().nullable().optional(),
  serviceAreas: z.array(z.string().trim().min(1)).optional(),
  availabilityRegular: z.string().trim().nullable().optional(),
  availabilityEmergency: z.string().trim().nullable().optional(),
  w9Received: z.boolean().optional(),
  agreementAccepted: z.boolean().optional(),
  pricingItems: z.array(PricingItemInputSchema).optional(),
  credentials: z
    .array(DraftCredentialProposalSchema)
    .refine(
      (list) => new Set(list.map((c) => c.credentialType)).size === list.length,
      'At most one credential per type (insurance or license) is allowed',
    )
    .optional(),
  submitForReview: z.boolean().optional(),
});
export type UpdateVendorFieldsRequest = z.infer<typeof UpdateVendorFieldsRequestSchema>;

export const VerifyCredentialRequestSchema = z.object({
  verificationStatus: VerificationStatusSchema,
  verificationNote: z.string().trim().max(500).nullable().optional(),
});
export type VerifyCredentialRequest = z.infer<typeof VerifyCredentialRequestSchema>;

export const LogCorrectionRequestSchema = z.object({
  aiRunId: z.string().nullable().optional(),
  fieldPath: z.string().trim().min(1, 'Field path is required'),
  originalSuggestion: z.unknown(),
  correctedValue: z.unknown(),
  sourceQuote: z.string().trim().min(1, 'Source citation quote is required'),
  reason: z.string().trim().min(3, 'Please explain why this correction was needed'),
});
export type LogCorrectionRequest = z.infer<typeof LogCorrectionRequestSchema>;

export const RerunAiRequestSchema = z.object({
  promptVersion: PromptVersionSchema.default('v2'),
  packetDbId: z.string().optional(),
  simulateAiFailure: z.boolean().default(false),
  applyToDraft: z.boolean().default(false),
});
export type RerunAiRequest = z.infer<typeof RerunAiRequestSchema>;

export const FixturePacketSchema = z.object({
  packet_id: z.string(),
  vendor_id: z.string(),
  source_type: z.string(),
  text: z.string(),
  classification: z.string(),
});
export type FixturePacket = z.infer<typeof FixturePacketSchema>;
