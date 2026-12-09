import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DemoPolicySchema,
  FixturePacketSchema,
  type DemoPolicy,
  type FixturePacket,
} from '@newco/shared';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function resolveFixturesDir(): string {
  // Works from both src/infrastructure/db and dist/infrastructure/db
  const repoRoot = path.resolve(__dirname, '../../../../..');
  return path.join(repoRoot, 'fixtures');
}

export function loadDemoPolicy(fixturesDir = resolveFixturesDir()): DemoPolicy {
  const raw = fs.readFileSync(path.join(fixturesDir, 'demo_policy.json'), 'utf-8');
  return DemoPolicySchema.parse(JSON.parse(raw));
}

export function loadFixturePackets(fixturesDir = resolveFixturesDir()): FixturePacket[] {
  const raw = fs.readFileSync(path.join(fixturesDir, 'vendor_packets.json'), 'utf-8');
  return z.array(FixturePacketSchema).parse(JSON.parse(raw));
}
