import { Router } from 'express';
import {
  IntakeRequestSchema,
  LogCorrectionRequestSchema,
  RerunAiRequestSchema,
  UpdateVendorFieldsRequestSchema,
  VerifyCredentialRequestSchema,
} from '@newco/shared';
import type { CorrectionService } from '../../application/correctionService.js';
import type { VendorIntakeService } from '../../application/vendorIntakeService.js';
import type { VendorReviewService } from '../../application/vendorReviewService.js';
import type { createAuthMiddleware } from '../middleware/authMiddleware.js';

function readParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export function createVendorRouter(deps: {
  intakeService: VendorIntakeService;
  reviewService: VendorReviewService;
  correctionService: CorrectionService;
  auth: ReturnType<typeof createAuthMiddleware>;
}): Router {
  const router = Router();

  router.get('/', deps.auth.requireAuth, (req, res) => {
    const vendors = deps.reviewService.listVendors(req.user!);
    res.json({ vendors });
  });

  router.get(
    '/approved',
    deps.auth.requireAuth,
    deps.auth.requireStaff,
    (req, res) => {
      const vendors = deps.reviewService.listApprovedVendors(req.user!);
      res.json({ vendors });
    },
  );

  router.post('/intake', deps.auth.requireAuth, async (req, res) => {
    const parsed = IntakeRequestSchema.parse(req.body);
    const outcome = await deps.intakeService.submitIntake(req.user!, parsed);
    res.status(201).json(outcome);
  });

  router.get('/:id', deps.auth.requireAuth, (req, res) => {
    const vendor = deps.reviewService.getVendorDetail(
      req.user!,
      readParam(req.params.id),
    );
    res.json({ vendor });
  });

  router.patch('/:id', deps.auth.requireAuth, (req, res) => {
    const parsed = UpdateVendorFieldsRequestSchema.parse(req.body);
    const vendor = deps.reviewService.updateVendorFields(
      req.user!,
      readParam(req.params.id),
      parsed,
    );
    res.json({ vendor });
  });

  router.post(
    '/:id/credentials/:credentialId/verify',
    deps.auth.requireAuth,
    deps.auth.requireStaff,
    (req, res) => {
      const parsed = VerifyCredentialRequestSchema.parse(req.body);
      const vendor = deps.reviewService.verifyCredential(
        req.user!,
        readParam(req.params.id),
        readParam(req.params.credentialId),
        parsed,
      );
      res.json({ vendor });
    },
  );

  router.post(
    '/:id/approve',
    deps.auth.requireAuth,
    deps.auth.requireStaff,
    (req, res) => {
      const vendor = deps.reviewService.approveVendor(
        req.user!,
        readParam(req.params.id),
      );
      res.json({ vendor });
    },
  );

  router.post(
    '/:id/reject',
    deps.auth.requireAuth,
    deps.auth.requireStaff,
    (req, res) => {
      const vendor = deps.reviewService.rejectVendor(
        req.user!,
        readParam(req.params.id),
      );
      res.json({ vendor });
    },
  );

  router.post(
    '/:id/corrections',
    deps.auth.requireAuth,
    deps.auth.requireStaff,
    (req, res) => {
      const parsed = LogCorrectionRequestSchema.parse(req.body);
      const correction = deps.correctionService.logCorrection(
        req.user!,
        readParam(req.params.id),
        parsed,
      );
      res.status(201).json({ correction });
    },
  );

  router.post(
    '/:id/ai-rerun',
    deps.auth.requireAuth,
    deps.auth.requireStaff,
    async (req, res) => {
      const parsed = RerunAiRequestSchema.parse(req.body);
      const outcome = await deps.reviewService.rerunAiExtraction(
        req.user!,
        readParam(req.params.id),
        parsed,
      );
      res.json(outcome);
    },
  );

  return router;
}
