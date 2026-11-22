import { randomUUID } from 'node:crypto';

import { hashPassword } from './auth.js';
import { ensureAdmin } from './bootstrap.js';
import { config } from './config.js';
import { openDb, transaction } from './db.js';
import { dayOf } from './utils/dates.js';

/**
 * Creates the admin and one demo account with test data, for other groups to try the API
 * (the assignment asks for "satu akun uji"). Run: `npm run seed`. Safe to run again.
 * Only test data is written. Never put real personal data here.
 */
const db = openDb(config.dbPath);

if (await ensureAdmin(db, config)) console.log(`Admin created: ${config.adminEmail}`);

const email = (process.env.TEST_USER_EMAIL ?? 'uji@teduh.example').toLowerCase();
const password = process.env.TEST_USER_PASSWORD ?? 'TeduhUji2026';

if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
  console.log(`Test account already exists: ${email}`);
} else {
  const id = randomUUID();
  const now = new Date();
  const DAY = 86_400_000;

  const MOODS = [3, 4, 2, 3, 5, 4, 3, 2, 4, 5, 3, 4, 3, 2, 4, 5];
  const EMOTIONS = [['Tenang'], ['Bersyukur', 'Tenang'], ['Cemas', 'Lelah'], ['Tenang'], ['Senang']];
  const CONTEXTS = [['Kuliah'], ['Teman'], ['Tugas'], [], ['Keluarga']];
  const passwordHash = await hashPassword(password);

  transaction(db, () => {
    db.prepare(
      'INSERT INTO users (id, email, password_hash, role, display_name, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(id, email, passwordHash, 'user', 'Akun Uji', now.toISOString());

    const insertMood = db.prepare(
      `INSERT INTO mood_entries (user_id, mood, energy, emotions, contexts, day, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    MOODS.forEach((mood, index) => {
      const when = new Date(now.getTime() - (MOODS.length - 1 - index) * DAY);
      insertMood.run(
        id,
        mood,
        ((index * 2) % 5) + 1,
        JSON.stringify(EMOTIONS[index % EMOTIONS.length]),
        JSON.stringify(CONTEXTS[index % CONTEXTS.length]),
        dayOf(when, config.tzOffsetMinutes),
        when.toISOString(),
        when.toISOString(),
      );
    });

    // A WHO-5 from 15 days ago, so the demo account may fill a new one right away.
    db.prepare('INSERT INTO who5_assessments (user_id, score, answers, created_at) VALUES (?, ?, ?, ?)').run(
      id,
      56,
      JSON.stringify([3, 3, 2, 3, 3]),
      new Date(now.getTime() - 15 * DAY).toISOString(),
    );

    db.prepare(
      `INSERT INTO coping_sessions (user_id, technique_id, emotion, mood_before, mood_after, completed, created_at)
       VALUES (?, 'napas-478', 'Cemas', 2, 3, 1, ?)`,
    ).run(id, new Date(now.getTime() - 3 * DAY).toISOString());
  });

  console.log(`Test account created: ${email} (id ${id})`);
}

db.close();
