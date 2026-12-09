import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { openDatabase } from './database.js';
import { loadDemoPolicy, loadFixturePackets } from './fixturesLoader.js';
import { DEMO_ACCOUNTS, seedDatabase } from './seedDatabase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../../..');
dotenv.config({ path: path.join(repoRoot, '.env') });

async function main() {
  const configuredPath = process.env.DATABASE_PATH || './apps/api/data/newco.sqlite';
  const resolvedDbPath = path.isAbsolute(configuredPath)
    ? configuredPath
    : path.resolve(repoRoot, configuredPath);

  const policy = loadDemoPolicy();
  const packets = loadFixturePackets();
  const db = openDatabase(resolvedDbPath);

  try {
    await seedDatabase(db, policy, packets);
    console.log(`Seeded NewCo Vendor Network SQLite database at: ${resolvedDbPath}`);
    console.log(`Evaluation clock (as_of_date): ${policy.as_of_date}`);
    console.log('Demo accounts:');
    for (const acct of DEMO_ACCOUNTS) {
      console.log(`  - [${acct.role.toUpperCase()}] ${acct.email} / ${acct.password} (${acct.label})`);
    }
  } finally {
    db.close();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
