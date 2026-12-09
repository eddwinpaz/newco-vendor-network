import { Router } from 'express';
import type { FixturePacket } from '@newco/shared';
import type { PromptRegistry } from '../../ai/promptRegistry.js';
import type {
  IClock,
  IExtractionProvider,
  IPolicyReader,
} from '../../domain/ports.js';
import type { createAuthMiddleware } from '../middleware/authMiddleware.js';

export function createMetaRouter(deps: {
  policyReader: IPolicyReader;
  clock: IClock;
  extractionProvider: IExtractionProvider;
  promptRegistry: PromptRegistry;
  fixturePackets: FixturePacket[];
  auth: ReturnType<typeof createAuthMiddleware>;
}): Router {
  const router = Router();

  router.get('/meta', (_req, res) => {
    res.json({
      asOfDate: deps.clock.asOfDate(),
      policy: deps.policyReader.getPolicy(),
      categories: deps.policyReader.getServiceCategories(),
      ai: {
        executionMode: deps.extractionProvider.executionMode,
        modelName: deps.extractionProvider.modelName,
        prompts: deps.promptRegistry.list().map((p) => ({
          version: p.version,
          title: p.title,
          changelog: p.changelog,
        })),
      },
    });
  });

  // Synthetic fixture packets for quick demo pasting:
  // Enforces own-vendor visibility (vendors only see their own fixture packet; staff sees all 3).
  router.get('/fixtures/packets', deps.auth.requireAuth, (req, res) => {
    const user = req.user!;
    const packets =
      user.role === 'staff'
        ? deps.fixturePackets
        : deps.fixturePackets.filter((p) => p.vendor_id === user.vendorId);
    res.json({ packets });
  });

  return router;
}
