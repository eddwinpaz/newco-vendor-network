import crypto from 'node:crypto';
import type {
  AiRunRecord,
  IntakeRequest,
  SessionUser,
  VendorDetail,
} from '@newco/shared';
import { coversTargetServiceArea } from '../domain/approvalPolicyEngine.js';
import { ForbiddenError } from '../domain/errors.js';
import { PricingValidator } from '../domain/pricingValidator.js';
import type {
  IAiRunRepository,
  IClock,
  IExtractionProvider,
  IPolicyReader,
  IVendorRepository,
} from '../domain/ports.js';
import type { VendorReviewService } from './vendorReviewService.js';

export interface IntakeOutcome {
  vendor: VendorDetail;
  aiRun: AiRunRecord | null;
  aiFallback: boolean;
  fallbackReason: string | null;
}

export class VendorIntakeService {
  private readonly pricingValidator = new PricingValidator();

  constructor(
    private readonly vendorRepo: IVendorRepository,
    private readonly aiRunRepo: IAiRunRepository,
    private readonly policyReader: IPolicyReader,
    private readonly clock: IClock,
    private readonly extractionProvider: IExtractionProvider,
    private readonly reviewService: VendorReviewService,
  ) {}

  async submitIntake(actor: SessionUser, request: IntakeRequest): Promise<IntakeOutcome> {
    const nowIso = this.clock.nowIso();
    let vendorId: string;

    if (actor.role === 'vendor') {
      if (!actor.vendorId) {
        throw new ForbiddenError('Vendor session is not bound to a vendor record.');
      }
      if (request.vendorId && request.vendorId !== actor.vendorId) {
        throw new ForbiddenError(
          'Vendors may only submit intake packets for their own vendor record.',
        );
      }
      vendorId = actor.vendorId;
    } else {
      vendorId =
        request.vendorId?.trim() || `vendor-${crypto.randomUUID().slice(0, 8)}`;
    }

    const existing = this.vendorRepo.findSummaryById(vendorId);
    if (!existing) {
      this.vendorRepo.createVendor({
        id: vendorId,
        ownerUserId: actor.role === 'vendor' ? actor.id : null,
        nowIso,
        fields: { status: 'draft' },
      });
    } else if (actor.role === 'vendor') {
      const ownsRecord =
        existing.ownerUserId === actor.id || actor.vendorId === existing.id;
      if (!ownsRecord) {
        throw new ForbiddenError('You cannot submit intake packets for another vendor.');
      }
      if (existing.status === 'approved') {
        throw new ForbiddenError(
          'Approved vendor records cannot be modified directly via vendor intake; contact NewCo staff.',
        );
      }
    }

    const packetDbId = `pkt-${crypto.randomUUID()}`;
    const packetId =
      request.packetId?.trim() || `VN-MANUAL-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;

    // Always persist the immutable raw vendor packet first so evidence is never lost.
    this.vendorRepo.addPacket({
      id: packetDbId,
      vendorId,
      packetId,
      sourceType: request.sourceType,
      rawText: request.rawText,
      submittedByUserId: actor.id,
      createdAt: nowIso,
    });

    if (request.manualOnly) {
      const detail = this.reviewService.getVendorDetail(actor, vendorId);
      return {
        vendor: detail,
        aiRun: null,
        aiFallback: false,
        fallbackReason: null,
      };
    }

    if (request.simulateAiFailure) {
      const errorMessage =
        'Simulated AI provider outage (manual fallback mode enabled). Packet saved safely; enter or edit fields manually below.';
      const failedRun = this.aiRunRepo.saveRun({
        id: `run-${crypto.randomUUID()}`,
        vendorId,
        packetDbId,
        executionMode: this.extractionProvider.executionMode,
        modelName: this.extractionProvider.modelName,
        promptVersion: request.promptVersion,
        status: 'failed',
        errorMessage,
        toolCalls: [],
        proposedDraft: null,
        durationMs: 1,
        createdByUserId: actor.id,
        createdAt: nowIso,
      });

      const detail = this.reviewService.getVendorDetail(actor, vendorId);
      return {
        vendor: detail,
        aiRun: failedRun,
        aiFallback: true,
        fallbackReason: errorMessage,
      };
    }

    try {
      const extracted = await this.extractionProvider.extract({
        packetId,
        sourceType: request.sourceType,
        rawText: request.rawText,
        promptVersion: request.promptVersion,
      });

      // Validate proposed pricing BEFORE committing either ai_runs or draft fields so failure
      // never leaves half-mutated DB state or duplicate succeeded+failed ai_runs rows.
      if (extracted.proposedDraft.pricingItems.length > 0) {
        this.pricingValidator.assertValid(extracted.proposedDraft.pricingItems);
      }

      const aiRun = this.vendorRepo.runInTransaction(() => {
        const savedRun = this.aiRunRepo.saveRun({
          id: `run-${crypto.randomUUID()}`,
          vendorId,
          packetDbId,
          executionMode: extracted.executionMode,
          modelName: extracted.modelName,
          promptVersion: extracted.promptVersion,
          status: 'succeeded',
          errorMessage: null,
          toolCalls: extracted.toolCalls,
          proposedDraft: extracted.proposedDraft,
          durationMs: extracted.durationMs,
          createdByUserId: actor.id,
          createdAt: nowIso,
        });

        this.applyProposedDraft(vendorId, extracted.proposedDraft, nowIso);
        return savedRun;
      });

      const detail = this.reviewService.getVendorDetail(actor, vendorId);
      return {
        vendor: detail,
        aiRun,
        aiFallback: false,
        fallbackReason: null,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : 'AI extraction failed unexpectedly. Manual intake remains available.';

      const failedRun = this.aiRunRepo.saveRun({
        id: `run-${crypto.randomUUID()}`,
        vendorId,
        packetDbId,
        executionMode: this.extractionProvider.executionMode,
        modelName: this.extractionProvider.modelName,
        promptVersion: request.promptVersion,
        status: 'failed',
        errorMessage,
        toolCalls: [],
        proposedDraft: null,
        durationMs: 0,
        createdByUserId: actor.id,
        createdAt: nowIso,
      });

      const detail = this.reviewService.getVendorDetail(actor, vendorId);
      return {
        vendor: detail,
        aiRun: failedRun,
        aiFallback: true,
        fallbackReason: errorMessage,
      };
    }
  }

  applyProposedDraft(
    vendorId: string,
    draft: NonNullable<AiRunRecord['proposedDraft']>,
    nowIso: string,
  ): void {
    const policy = this.policyReader.getPolicy();
    const coversTarget = coversTargetServiceArea(
      draft.serviceAreas,
      policy.target_service_area,
    );

    // AI may ONLY create/update draft or in_review state — NEVER approved.
    this.vendorRepo.updateVendorFields(
      vendorId,
      {
        companyName: draft.companyName,
        contactName: draft.contactName,
        contactEmail: draft.contactEmail,
        contactPhone: draft.contactPhone,
        preferredLanguage: draft.preferredLanguage,
        serviceCategory: draft.serviceCategory,
        serviceAreas: draft.serviceAreas,
        coversTargetArea: coversTarget,
        availabilityRegular: draft.availabilityRegular,
        availabilityEmergency: draft.availabilityEmergency,
        w9Received: draft.w9Received,
        agreementAccepted: draft.agreementAccepted,
        status: 'in_review',
      },
      nowIso,
    );

    this.vendorRepo.replacePricingItems(vendorId, draft.pricingItems);

    // Credentials created by AI ALWAYS begin unverified; staff must verify explicitly.
    this.vendorRepo.replaceDraftCredentials(vendorId, draft.credentials);
  }
}
