import { createApp } from './app.js';
import { ensureAdmin } from './bootstrap.js';
import { config } from './config.js';
import { openDb } from './db.js';

const db = openDb(config.dbPath);

if (await ensureAdmin(db, config)) console.log('Admin account created.');
if (!config.adminEmail) console.warn('ADMIN_EMAIL is not set: no admin can issue API keys.');

const app = createApp({ db, config });
const server = app.listen(config.port, () => {
  console.log(`Teduh core service listening on :${config.port} (docs at /api/docs)`);
});

// Docker sends SIGTERM on `docker compose down`: finish open requests, then close the database.
function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
