import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import type { AppContainer } from './container.js';
import { errorHandler } from './http/errorHandler.js';
import { createAuthMiddleware } from './http/middleware/authMiddleware.js';
import { createAuthRouter } from './http/routes/authRoutes.js';
import { createMetaRouter } from './http/routes/metaRoutes.js';
import { createVendorRouter } from './http/routes/vendorRoutes.js';

export function createApp(container: AppContainer, webOrigin: string): Express {
  const app = express();

  app.use(
    cors({
      origin: webOrigin,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '512kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      asOfDate: container.clock.asOfDate(),
      aiMode: container.extractionProvider.executionMode,
      modelName: container.extractionProvider.modelName,
    });
  });

  const auth = createAuthMiddleware(container.tokenService);

  app.use('/api/auth', createAuthRouter(container.authService, auth));
  app.use(
    '/api',
    createMetaRouter({
      policyReader: container.policyReader,
      clock: container.clock,
      extractionProvider: container.extractionProvider,
      promptRegistry: container.promptRegistry,
      fixturePackets: container.fixturePackets,
      auth,
    }),
  );
  app.use(
    '/api/vendors',
    createVendorRouter({
      intakeService: container.intakeService,
      reviewService: container.reviewService,
      correctionService: container.correctionService,
      auth,
    }),
  );

  app.use(errorHandler);

  return app;
}
