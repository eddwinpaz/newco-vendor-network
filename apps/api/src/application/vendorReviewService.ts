import crypto from 'node:crypto';
import type {
  AiRunRecord,
  RerunAiRequest,
  SessionUser,
  UpdateVendorFieldsRequest,
  VendorDetail,
  VendorSummary,
  VerifyCredentialRequest,
} from '@newco/shared';
import {
  ApprovalPolicyEngine,
  coversTargetServiceArea,
} from '../domain/approvalPolicyEngine.js';
import {
  ForbiddenError,
  NotFoundError,
  PolicyBlockedError,
  ValidationError,
} from '../domain/errors.js';
import { PricingValidator } from '../domain/pricingValidator.js';
import type {
  IAiRunRepository,
  IClock,
  ICorrectionRepository,
  IExtractionProvider,
  IPolicyReader,
  IVendorRepository,
} from '../domain/ports.js';

export class VendorReviewService {
  private readonly pricingValidator = new PricingValidator();

  constructor(
    private readonly vendorRepo: IVendorRepository,
    private readonly aiRunRepo: IAiRunRepository,
    private readonly correctionRepo: ICorrectionRepository,
    private readonly policyReader: IPolicyReader,
    private readonly policyEngine: ApprovalPolicyEngine,
    private readonly clock: IClock,
    private readonly extractionProvider: IExtractionProvider,
  ) {}

  listVendors(actor: SessionUser): VendorSummary[] {
    if (actor.role === 'staff') {
      return this.vendorRepo.listAllSummaries();
    }
    return this.vendorRepo.listByOwnerUserId(actor.id, actor.vendorId);
  }

  listApprovedVendors(actor: SessionUser): VendorDetail[] {
    this.assertStaff(actor);
    const approved = this.vendorRepo.listApprovedSummaries();
    return approved.map((summary) => this.assembleDetail(summary));
  }

  getVendorDetail(actor: SessionUser, vendorId: string): VendorDetail {
    const summary = this.vendorRepo.findSummaryById(vendorId);
    if (!summary) {
      if (actor.role === 'vendor' && actor.vendorId !== vendorId) {
        throw new ForbiddenError('Vendors may only access their own vendor record.');
      }
      throw new NotFoundError(`Vendor "${vendorId}" not found`);
    }

    this.assertCanAccessVendor(actor, summary);
    return this.assembleDetail(summary);
  }

  updateVendorFields(
    actor: SessionUser,
    vendorId: string,
    payload: UpdateVendorFieldsRequest,
  ): VendorDetail {
    const summary = this.vendorRepo.findSummaryById(vendorId);
    if (!summary) {
      if (actor.role === 'vendor' && actor.vendorId !== vendorId) {
        throw new ForbiddenError('Vendors may only edit their own vendor record.');
      }
      throw new NotFoundError(`Vendor "${vendorId}" not found`);
    }

    this.assertCanAccessVendor(actor, summary);

    if (actor.role === 'vendor' && summary.status === 'approved') {
      throw new ForbiddenError(
        'Approved vendor records cannot be modified directly by a vendor; contact NewCo staff.',
      );
    }

    if (payload.pricingItems !== undefined) {
      this.pricingValidator.assertValid(payload.pricingItems);
    }

    const policy = this.policyReader.getPolicy();
    const nextAreas =
      payload.serviceAreas !== undefined ? payload.serviceAreas : summary.serviceAreas;
    const coversTarget = coversTargetServiceArea(nextAreas, policy.target_service_area);

    const nextStatus =
      payload.submitForReview && summary.status === 'draft'
        ? 'in_review'
        : summary.status;

    this.vendorRepo.runInTransaction(() => {
      this.vendorRepo.updateVendorFields(
        vendorId,
        {
          companyName: payload.companyName,
          contactName: payload.contactName,
          contactEmail: payload.contactEmail,
          contactPhone: payload.contactPhone,
          preferredLanguage: payload.preferredLanguage,
          serviceCategory: payload.serviceCategory,
          serviceAreas: payload.serviceAreas,
          coversTargetArea: coversTarget,
          availabilityRegular: payload.availabilityRegular,
          availabilityEmergency: payload.availabilityEmergency,
          w9Received: payload.w9Received,
          agreementAccepted: payload.agreementAccepted,
          status: nextStatus,
        },
        this.clock.nowIso(),
      );

      if (payload.pricingItems !== undefined) {
        this.vendorRepo.replacePricingItems(vendorId, payload.pricingItems);
      }

      if (payload.credentials !== undefined) {
        this.vendorRepo.replaceDraftCredentials(vendorId, payload.credentials);
      }
    });

    this.enforceApprovedInvariant(vendorId);
    return this.getVendorDetail(actor, vendorId);
  }

  verifyCredential(
    actor: SessionUser,
    vendorId: string,
    credentialId: string,
    payload: VerifyCredentialRequest,
  ): VendorDetail {
    this.assertStaff(actor);

    const summary = this.vendorRepo.findSummaryById(vendorId);
    if (!summary) throw new NotFoundError(`Vendor "${vendorId}" not found`);

    const credential = this.vendorRepo.findCredentialById(credentialId);
    if (!credential || credential.vendorId !== vendorId) {
      throw new NotFoundError(
        `Credential "${credentialId}" not found for vendor "${vendorId}"`,
      );
    }

    const isActioned = payload.verificationStatus !== 'unverified';

    this.vendorRepo.updateCredentialVerification({
      credentialId,
      verificationStatus: payload.verificationStatus,
      verifiedByUserId: isActioned ? actor.id : null,
      verifiedAt: isActioned ? this.clock.nowIso() : null,
      verificationNote: payload.verificationNote ?? null,
    });

    this.enforceApprovedInvariant(vendorId);
    return this.getVendorDetail(actor, vendorId);
  }

  approveVendor(actor: SessionUser, vendorId: string): VendorDetail {
    this.assertStaff(actor);

    const detail = this.getVendorDetail(actor, vendorId);
    if (!detail.approvalGate.eligible) {
      throw new PolicyBlockedError(
        'Approval blocked by Harbor Island vendor policy.',
        detail.approvalGate,
      );
    }

    this.vendorRepo.markApproved(vendorId, actor.id, this.clock.nowIso());
    return this.getVendorDetail(actor, vendorId);
  }

  rejectVendor(actor: SessionUser, vendorId: string): VendorDetail {
    this.assertStaff(actor);

    const summary = this.vendorRepo.findSummaryById(vendorId);
    if (!summary) throw new NotFoundError(`Vendor "${vendorId}" not found`);

    this.vendorRepo.markRejected(vendorId, this.clock.nowIso());
    return this.getVendorDetail(actor, vendorId);
  }

  async rerunAiExtraction(
    actor: SessionUser,
    vendorId: string,
    payload: RerunAiRequest,
  ): Promise<{ vendor: VendorDetail; aiRun: AiRunRecord; aiFallback: boolean }> {
    this.assertStaff(actor);

    const summary = this.vendorRepo.findSummaryById(vendorId);
    if (!summary) throw new NotFoundError(`Vendor "${vendorId}" not found`);

    const packets = this.vendorRepo.listPackets(vendorId);
    const packet = payload.packetDbId
      ? packets.find((p) => p.id === payload.packetDbId)
      : packets[0];

    if (!packet) {
      throw new ValidationError('No intake packet found to re-run extraction on.');
    }

    const nowIso = this.clock.nowIso();

    if (payload.simulateAiFailure) {
      const failed = this.aiRunRepo.saveRun({
        id: `run-${crypto.randomUUID()}`,
        vendorId,
        packetDbId: packet.id,
        executionMode: this.extractionProvider.executionMode,
        modelName: this.extractionProvider.modelName,
        promptVersion: payload.promptVersion,
        status: 'failed',
        errorMessage: 'Simulated AI provider outage during re-run; existing draft preserved.',
        toolCalls: [],
        proposedDraft: null,
        durationMs: 1,
        createdByUserId: actor.id,
        createdAt: nowIso,
      });
      return {
        vendor: this.getVendorDetail(actor, vendorId),
        aiRun: failed,
        aiFallback: true,
      };
    }

    try {
      const extracted = await this.extractionProvider.extract({
        packetId: packet.packetId,
        sourceType: packet.sourceType,
        rawText: packet.rawText,
        promptVersion: payload.promptVersion,
      });

      if (payload.applyToDraft && extracted.proposedDraft.pricingItems.length > 0) {
        this.pricingValidator.assertValid(extracted.proposedDraft.pricingItems);
      }

      const aiRun = this.vendorRepo.runInTransaction(() => {
        const savedRun = this.aiRunRepo.saveRun({
          id: `run-${crypto.randomUUID()}`,
          vendorId,
          packetDbId: packet.id,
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

        if (payload.applyToDraft) {
          const policy = this.policyReader.getPolicy();
          const draft = extracted.proposedDraft;
          // Applying a new AI draft always returns an approved vendor to in_review for staff sign-off.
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
              coversTargetArea: coversTargetServiceArea(
                draft.serviceAreas,
                policy.target_service_area,
              ),
              availabilityRegular: draft.availabilityRegular,
              availabilityEmergency: draft.availabilityEmergency,
              w9Received: draft.w9Received,
              agreementAccepted: draft.agreementAccepted,
              status: 'in_review',
            },
            nowIso,
          );
          this.vendorRepo.replacePricingItems(vendorId, draft.pricingItems);
          this.vendorRepo.replaceDraftCredentials(vendorId, draft.credentials);
        }

        return savedRun;
      });

      this.enforceApprovedInvariant(vendorId);
      return {
        vendor: this.getVendorDetail(actor, vendorId),
        aiRun,
        aiFallback: false,
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'AI extraction re-run failed.';
      const failed = this.aiRunRepo.saveRun({
        id: `run-${crypto.randomUUID()}`,
        vendorId,
        packetDbId: packet.id,
        executionMode: this.extractionProvider.executionMode,
        modelName: this.extractionProvider.modelName,
        promptVersion: payload.promptVersion,
        status: 'failed',
        errorMessage: message,
        toolCalls: [],
        proposedDraft: null,
        durationMs: 0,
        createdByUserId: actor.id,
        createdAt: nowIso,
      });
      return {
        vendor: this.getVendorDetail(actor, vendorId),
        aiRun: failed,
        aiFallback: true,
      };
    }
  }

  /**
   * Post-approval safety invariant: if an already-approved vendor is modified such that
   * it no longer satisfies Harbor Island approval policy, automatically demote it back to
   * `in_review` and clear approval metadata so Approved Directory never serves ineligible vendors.
   */
  private enforceApprovedInvariant(vendorId: string): void {
    const summary = this.vendorRepo.findSummaryById(vendorId);
    if (!summary || summary.status !== 'approved') return;
    const detail = this.assembleDetail(summary);
    if (!detail.approvalGate.eligible) {
      this.vendorRepo.updateVendorFields(
        vendorId,
        { status: 'in_review' },
        this.clock.nowIso(),
      );
    }
  }

  private assembleDetail(summary: VendorSummary): VendorDetail {
    const packets = this.vendorRepo.listPackets(summary.id);
    const pricingItems = this.vendorRepo.listPricingItems(summary.id);
    const credentials = this.vendorRepo.listCredentials(summary.id);
    const aiRuns = this.aiRunRepo.listByVendorId(summary.id);
    const corrections = this.correctionRepo.listByVendorId(summary.id);
    const approvalGate = this.policyEngine.evaluate({
      vendor: summary,
      pricingItems,
      credentials,
    });

    return {
      ...summary,
      packets,
      pricingItems,
      credentials,
      aiRuns,
      corrections,
      approvalGate,
    };
  }

  private assertCanAccessVendor(actor: SessionUser, vendor: VendorSummary): void {
    if (actor.role === 'staff') return;
    const ownsRecord =
      actor.vendorId === vendor.id || vendor.ownerUserId === actor.id;
    if (!ownsRecord) {
      throw new ForbiddenError('Vendors may only access their own vendor record.');
    }
  }

  private assertStaff(actor: SessionUser): void {
    if (actor.role !== 'staff') {
      throw new ForbiddenError(
        'Only authenticated NewCo staff reviewers may perform this action.',
      );
    }
  }
}
