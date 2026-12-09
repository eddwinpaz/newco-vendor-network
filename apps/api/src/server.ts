import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createApp } from './app.js';
import { createContainer } from './container.js';
import { seedDatabase } from './infrastructure/db/seedDatabase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
dotenv.config({ path: path.join(repoRoot, '.env') });

async function start() {
  const port = Number(process.env.PORT || 3001);
  const webOrigin = process.env.WEB_ORIGIN || 'http://localhost:5173';
  const configuredPath = process.env.DATABASE_PATH || './apps/api/data/newco.sqlite';
  const databasePath = path.isAbsolute(configuredPath)
    ? configuredPath
    : path.resolve(repoRoot, configuredPath);

  const aiMode = process.env.AI_MODE === 'live' ? 'live' : 'fixture';
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || undefined;
  const geminiModel = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';

  if (aiMode === 'live' && !geminiApiKey) {
    console.warn(
      '[NewCo API] AI_MODE=live requested but GEMINI_API_KEY is empty — falling back to clearly labeled simulated_fixture mode.',
    );
  }

  const container = createContainer({
    databasePath,
    sessionSecret:
      process.env.SESSION_SECRET || 'dev-newco-harbor-island-session-secret-local',
    webOrigin,
    aiMode,
    geminiApiKey,
    geminiModel,
    asOfDateOverride: process.env.AS_OF_DATE?.trim() || undefined,
  });

  // Ensure demo accounts & categories exist even on first start without running seed separately.
  await seedDatabase(container.db, container.policy, container.fixturePackets);

  const app = createApp(container, webOrigin);

  app.listen(port, () => {
    console.log(`[NewCo API] Listening on http://localhost:${port}`);
    console.log(
      `[NewCo API] Policy clock: ${container.clock.asOfDate()} | AI mode: ${container.extractionProvider.executionMode} (${container.extractionProvider.modelName})`,
    );
  });
}

start().catch((err) => {
  console.error('[NewCo API] Startup failed:', err);
  process.exit(1);
});
