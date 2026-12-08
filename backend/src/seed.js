import { ensureAdmin } from './bootstrap.js';
import { config } from './config.js';
import { openDb } from './db.js';
import { seedTestData } from './testData.js';

/**
 * Creates the admin and the test accounts. Run: `npm run seed`.
 * Run it again before a demo: it gives the test accounts fresh data (see testData.js).
 */
const db = openDb(config.dbPath);

if (await ensureAdmin(db, config)) console.log(`Admin created: ${config.adminEmail}`);

const accounts = await seedTestData(db, config, {
  email: process.env.TEST_USER_EMAIL ?? 'uji@teduh.example',
  password: process.env.TEST_USER_PASSWORD ?? 'TeduhUji2026',
});
for (const account of accounts) console.log(`Test account ${account.status}: ${account.email} (id ${account.id})`);

db.close();
