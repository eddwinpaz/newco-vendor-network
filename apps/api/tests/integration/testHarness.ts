import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createContainer, type AppContainer } from '../../src/container.js';
import { FixedClock } from '../../src/domain/clock.js';
import type { IExtractionProvider } from '../../src/domain/ports.js';
import {
  DEMO_ACCOUNTS,
  seedDatabase,
} from '../../src/infrastructure/db/seedDatabase.js';

export interface TestContext {
  app: Express;
  container: AppContainer;
  loginAs(accountKey: 'vendorA' | 'vendorB' | 'staff'): Promise<string>;
  cleanup(): void;
}

export async function createTestContext(options?: {
  extractionProviderOverride?: IExtractionProvider;
}): Promise<TestContext> {
  const container = createContainer({
    databasePath: ':memory:',
    sessionSecret: 'test-suite-session-secret-32-chars',
    webOrigin: 'http://localhost:5173',
    aiMode: 'fixture',
    geminiModel: 'gemini-4-hydrogen',
    clockOverride: new FixedClock('2026-12-08', '2026-12-08T15:00:00.000Z'),
    extractionProviderOverride: options?.extractionProviderOverride,
  });

  await seedDatabase(container.db, container.policy, container.fixturePackets);
  const app = createApp(container, 'http://localhost:5173');

  async function loginAs(accountKey: 'vendorA' | 'vendorB' | 'staff'): Promise<string> {
    const idx = accountKey === 'vendorA' ? 0 : accountKey === 'vendorB' ? 1 : 2;
    const acct = DEMO_ACCOUNTS[idx]!;
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: acct.email, password: acct.password })
      .expect(200);
    return res.body.token as string;
  }

  return {
    app,
    container,
    loginAs,
    cleanup() {
      container.close();
    },
  };
}
