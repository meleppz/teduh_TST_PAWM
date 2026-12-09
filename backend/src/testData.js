import { randomUUID } from 'node:crypto';

import { hashPassword } from './auth.js';
import { transaction } from './db.js';
import { dayOf } from './utils/dates.js';

/**
 * Test accounts for other groups to try the API (the assignment asks for "satu akun uji").
 * There are as many as the aggregate index needs before it shows numbers.
 * Only made-up data is written. Never put real personal data here.
 */
export const TEST_ACCOUNTS = 5;

const DAY = 86_400_000;
const NAME = 'Akun Uji';
const MOODS = [3, 4, 2, 3, 5, 4, 3, 2, 4, 5, 3, 4, 3, 2, 4, 5];
const EMOTIONS = [['Tenang'], ['Bersyukur', 'Tenang'], ['Cemas', 'Lelah'], ['Tenang'], ['Senang']];
const CONTEXTS = [['Kuliah'], ['Teman'], ['Tugas'], [], ['Keluarga']];
const WHO5 = [
  [3, 3, 2, 3, 3],
  [4, 3, 3, 4, 3],
  [2, 2, 1, 2, 3],
  [4, 4, 3, 3, 4],
  [3, 2, 3, 2, 2],
];

/** `uji@teduh.example`, then `uji2@teduh.example` and so on. */
const emailFor = (first, index) => (index === 0 ? first : first.replace('@', `${index + 1}@`));

/** Replaces one test account's data with data that ends today. */
function fill(db, config, userId, index, now) {
  for (const table of ['mood_entries', 'who5_assessments', 'coping_sessions']) {
    db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId);
  }

  const insertMood = db.prepare(
    `INSERT INTO mood_entries (user_id, mood, energy, emotions, contexts, day, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  MOODS.forEach((_, day) => {
    const when = new Date(now.getTime() - (MOODS.length - 1 - day) * DAY);
    // Each account starts at another point of the pattern, so they do not all look the same.
    const at = day + index * 3;
    insertMood.run(
      userId,
      MOODS[at % MOODS.length],
      ((at * 2) % 5) + 1,
      JSON.stringify(EMOTIONS[at % EMOTIONS.length]),
      JSON.stringify(CONTEXTS[at % CONTEXTS.length]),
      dayOf(when, config.tzOffsetMinutes),
      when.toISOString(),
      when.toISOString(),
    );
  });

  // A WHO-5 from 15 days ago, so a test account may fill a new one right away.
  const answers = WHO5[index % WHO5.length];
  db.prepare('INSERT INTO who5_assessments (user_id, score, answers, created_at) VALUES (?, ?, ?, ?)').run(
    userId,
    answers.reduce((sum, value) => sum + value, 0) * 4,
    JSON.stringify(answers),
    new Date(now.getTime() - 15 * DAY).toISOString(),
  );

  db.prepare(
    `INSERT INTO coping_sessions (user_id, technique_id, emotion, mood_before, mood_after, completed, created_at)
     VALUES (?, 'napas-478', 'Cemas', 2, 3, 1, ?)`,
  ).run(userId, new Date(now.getTime() - 3 * DAY).toISOString());
}

/**
 * Creates the test accounts, or refreshes their data when they already exist (their ids stay the
 * same). The first one also gives consent to every group that has an API key, so a group can try
 * the per-user summary right away. Returns one `{ email, id, status }` per account.
 */
export async function seedTestData(db, config, { email, password, city = 'bandung', now = new Date() }) {
  const passwordHash = await hashPassword(password);
  const first = email.toLowerCase();

  return transaction(db, () => {
    const results = [];
    for (let index = 0; index < TEST_ACCOUNTS; index += 1) {
      const address = emailFor(first, index);
      const existing = db.prepare('SELECT id, display_name FROM users WHERE email = ?').get(address);

      // Never touch an account that this script did not make.
      if (existing && !existing.display_name.startsWith(NAME)) {
        results.push({ email: address, id: existing.id, status: 'skipped' });
        continue;
      }

      const id = existing?.id ?? randomUUID();
      if (!existing) {
        db.prepare(
          'INSERT INTO users (id, email, password_hash, role, display_name, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(id, address, passwordHash, 'user', index === 0 ? NAME : `${NAME} ${index + 1}`, now.toISOString());
      }
      fill(db, config, id, index, now);
      // All in one city, so the city statistics can be tried right away.
      db.prepare('UPDATE users SET city = ? WHERE id = ?').run(city, id);

      if (index === 0) {
        // OR IGNORE: a consent that was revoked on purpose stays revoked.
        db.prepare(
          `INSERT OR IGNORE INTO consents (user_id, group_slug, granted_at)
           SELECT ?, group_slug, ? FROM api_keys WHERE revoked_at IS NULL GROUP BY group_slug`,
        ).run(id, now.toISOString());
      }
      results.push({ email: address, id, status: existing ? 'refreshed' : 'created' });
    }
    return results;
  });
}
