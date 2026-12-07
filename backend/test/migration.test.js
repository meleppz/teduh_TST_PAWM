import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';

import { openDb } from '../src/db.js';

describe('database upgrade', () => {
  it('adds new columns to an existing database without losing rows', () => {
    const folder = mkdtempSync(join(tmpdir(), 'teduh-'));
    const path = join(folder, 'old.db');
    try {
      // The mood table as the first release created it.
      const old = new DatabaseSync(path);
      old.exec(`
        CREATE TABLE mood_entries (
          id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, mood INTEGER NOT NULL,
          energy INTEGER, emotions TEXT NOT NULL DEFAULT '[]', contexts TEXT NOT NULL DEFAULT '[]',
          day TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        INSERT INTO mood_entries (user_id, mood, day, created_at, updated_at)
        VALUES ('u1', 4, '2026-12-01', '2026-12-01T03:00:00.000Z', '2026-12-01T03:00:00.000Z');
      `);
      old.close();

      const db = openDb(path);
      const row = db.prepare('SELECT mood, entered_at FROM mood_entries').get();
      assert.equal(row.mood, 4);
      assert.equal(row.entered_at, null);
      db.close();
      openDb(path).close(); // opening again must not try to add the column twice
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
