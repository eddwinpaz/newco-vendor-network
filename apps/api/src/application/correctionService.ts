import crypto from 'node:crypto';
import type {
  LogCorrectionRequest,
  ReviewerCorrection,
  SessionUser,
} from '@newco/shared';
import { ForbiddenError, NotFoundError, ValidationError } from '../domain/errors.js';
import type {
  IAiRunRepository,
  IClock,
  ICorrectionRepository,
  IVendorRepository,
} from '../domain/ports.js';

export class CorrectionService {
  constructor(
    private readonly vendorRepo: IVendorRepository,
    private readonly aiRunRepo: IAiRunRepository,
    private readonly correctionRepo: ICorrectionRepository,
    private readonly clock: IClock,
  ) {}

  logCorrection(
    actor: SessionUser,
    vendorId: string,
    request: LogCorrectionRequest,
  ): ReviewerCorrection {
    if (actor.role !== 'staff') {
      throw new ForbiddenError('Only staff reviewers can log verified corrections.');
    }

    const vendor = this.vendorRepo.findSummaryById(vendorId);
    if (!vendor) {
      throw new NotFoundError(`Vendor "${vendorId}" not found`);
    }

    const aiRunId = request.aiRunId ?? null;
    if (aiRunId) {
      const run = this.aiRunRepo.findById(aiRunId);
      if (!run || run.vendorId !== vendorId) {
        throw new ValidationError(
          `AI run "${aiRunId}" does not belong to vendor "${vendorId}".`,
        );
      }
    }

    const correction: ReviewerCorrection = {
      id: `corr-${crypto.randomUUID()}`,
      vendorId,
      aiRunId,
      fieldPath: request.fieldPath,
      originalSuggestion: request.originalSuggestion,
      correctedValue: request.correctedValue,
      sourceQuote: request.sourceQuote,
      reason: request.reason,
      actorUserId: actor.id,
      actorName: actor.name,
      createdAt: this.clock.nowIso(),
    };

    return this.correctionRepo.saveCorrection(correction);
  }
}
