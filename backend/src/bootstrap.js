import { randomUUID } from 'node:crypto';

import { hashPassword } from './auth.js';

/** Creates the admin account from ADMIN_EMAIL / ADMIN_PASSWORD when it does not exist yet. */
export async function ensureAdmin(db, config) {
  if (!config.adminEmail || !config.adminPassword) return false;
  const email = config.adminEmail.trim().toLowerCase();
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return false;

  db.prepare(
    'INSERT INTO users (id, email, password_hash, role, display_name, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(randomUUID(), email, await hashPassword(config.adminPassword), 'admin', 'Admin', new Date().toISOString());
  return true;
}
