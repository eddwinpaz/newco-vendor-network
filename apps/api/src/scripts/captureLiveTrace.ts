import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import type { PromptVersion } from '@newco/shared';
import { GeminiExtractionProvider } from '../ai/geminiExtractionProvider.js';
import { PolicyToolExecutor } from '../ai/policyTool.js';
import { PromptRegistry } from '../ai/promptRegistry.js';
import { PolicyAnchoredClock } from '../domain/clock.js';
import { openDatabase } from '../infrastructure/db/database.js';
import {
  loadDemoPolicy,
  loadFixturePackets,
} from '../infrastructure/db/fixturesLoader.js';
import { SqlitePolicyRepository } from '../infrastructure/repositories/sqlitePolicyRepository.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../..');
dotenv.config({ path: path.join(repoRoot, '.env') });

async function main() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.error(
      'GEMINI_API_KEY is not set. Add GEMINI_API_KEY to .env in the repository root and re-run `npm run trace:live`.',
    );
    process.exit(1);
  }

  const packetIdArg = process.argv[2] || 'VN-003';
  const promptVersion = (process.argv[3] === 'v1' ? 'v1' : 'v2') as PromptVersion;
  const modelName = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';

  const policy = loadDemoPolicy();
  const packets = loadFixturePackets();
  const packet = packets.find((p) => p.packet_id === packetIdArg);
  if (!packet) {
    console.error(`Packet "${packetIdArg}" not found in fixtures/vendor_packets.json.`);
    process.exit(1);
  }

  const db = openDatabase(':memory:');
  const clock = new PolicyAnchoredClock(policy.as_of_date);
  const policyRepo = new SqlitePolicyRepository(db, policy);
  const toolExecutor = new PolicyToolExecutor(policyRepo, clock);
  const promptRegistry = new PromptRegistry();

  const provider = new GeminiExtractionProvider(
    { apiKey, modelName },
    toolExecutor,
    promptRegistry,
  );

  console.log(
    `Running LIVE Gemini extraction on ${packet.packet_id} with model=${modelName}, prompt=${promptVersion}, as_of_date=${policy.as_of_date}...\n`,
  );

  const result = await provider.extract({
    packetId: packet.packet_id,
    sourceType: packet.source_type,
    rawText: packet.text,
    promptVersion,
  });

  console.log(
    JSON.stringify(
      {
        executionMode: result.executionMode,
        modelName: result.modelName,
        promptVersion: result.promptVersion,
        durationMs: result.durationMs,
        toolCalls: result.toolCalls,
        proposedDraft: result.proposedDraft,
      },
      null,
      2,
    ),
  );

  db.close();
}

main().catch((err) => {
  console.error('Live trace failed:', err);
  process.exit(1);
});
