import * as SQLite from 'expo-sqlite';

/**
 * Everything Teduh keeps on the phone lives in SQLite. Each person has a database of their own,
 * so a second account on the same phone never sees the first one's check-ins and journal:
 * - guest mode (and the app before accounts existed) uses `teduh.db`;
 * - an account uses `teduh-<user id>.db`.
 * Signing out only switches to another file. Nothing is deleted, so the data is there again when
 * the same account signs back in.
 */
const GUEST_DATABASE = 'teduh.db';

/** Marks that an account has already taken over the guest data (see `claimGuestData`). */
export const CLAIMED_KEY = 'guest_data_claimed';

const SCHEMA = `
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS mood_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mood INTEGER NOT NULL CHECK (mood BETWEEN 1 AND 5),
    energy INTEGER CHECK (energy IS NULL OR energy BETWEEN 1 AND 5),
    emotions TEXT NOT NULL DEFAULT '[]',
    contexts TEXT NOT NULL DEFAULT '[]',
    day TEXT NOT NULL,
    created_at TEXT NOT NULL,
    -- Only for a check-in filled in for an earlier day: when it was actually typed in.
    entered_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_mood_entries_day ON mood_entries (day);

  CREATE TABLE IF NOT EXISTS wellbeing_assessments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
    answers TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS coping_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    technique_id TEXT NOT NULL,
    emotion TEXT NOT NULL,
    mood_before INTEGER NOT NULL CHECK (mood_before BETWEEN 1 AND 5),
    mood_after INTEGER CHECK (mood_after IS NULL OR mood_after BETWEEN 1 AND 5),
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_coping_sessions_emotion ON coping_sessions (emotion);

  CREATE TABLE IF NOT EXISTS journal_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );

  -- Bookkeeping for the optional backup to the Teduh server (see syncService). A row here means
  -- the item was handled: sent (server_id is its id there) or refused for good (server_id is null).
  CREATE TABLE IF NOT EXISTS sync_map (
    kind TEXT NOT NULL,
    local_id INTEGER NOT NULL,
    server_id INTEGER,
    dirty INTEGER NOT NULL DEFAULT 0,
    -- When the unsent edit was made.
    changed_at TEXT,
    PRIMARY KEY (kind, local_id)
  );
  CREATE INDEX IF NOT EXISTS idx_sync_map_server ON sync_map (kind, server_id);

  -- Check-ins deleted on the phone that still have to be deleted on the server.
  CREATE TABLE IF NOT EXISTS sync_deletes (
    kind TEXT NOT NULL,
    server_id INTEGER NOT NULL,
    changed_at TEXT,
    PRIMARY KEY (kind, server_id)
  );
`;

/** The tables that hold a person's data, with the columns that are copied between databases. */
const TABLES: Record<string, string[]> = {
  mood_entries: ['mood', 'energy', 'emotions', 'contexts', 'day', 'created_at', 'entered_at'],
  wellbeing_assessments: ['score', 'answers', 'created_at'],
  coping_sessions: ['technique_id', 'emotion', 'mood_before', 'mood_after', 'completed', 'created_at'],
  journal_notes: ['title', 'body', 'created_at', 'updated_at'],
  settings: ['key', 'value'],
};

/** The user id whose data is open now, or null for guest mode. */
let owner: string | null = null;
let current: { name: string; promise: Promise<SQLite.SQLiteDatabase> } | null = null;

/** File name of one person's database. The id only holds letters, digits and dashes. */
export function databaseNameFor(userId: string | null): string {
  if (!userId) return GUEST_DATABASE;
  return `teduh-${userId.replace(/[^a-zA-Z0-9_-]/g, '_')}.db`;
}

/** Columns added after the first version: a database that is already on a phone gets them here. */
async function addMissingColumns(db: SQLite.SQLiteDatabase): Promise<void> {
  const added = [
    ['mood_entries', 'entered_at'],
    ['sync_map', 'changed_at'],
    ['sync_deletes', 'changed_at'],
  ];
  for (const [table, name] of added) {
    const columns = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
    if (!columns.some((column) => column.name === name)) {
      await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${name} TEXT`);
    }
  }
}

async function openNamed(name: string): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(name);
  await db.execAsync(SCHEMA);
  await addMissingColumns(db);
  return db;
}

/** The user id whose data is open now, or null for guest mode. */
export const getDatabaseOwner = (): string | null => owner;

/** Opens (once) and returns the database of whoever is using the app now. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  const name = databaseNameFor(owner);
  if (!current || current.name !== name) {
    const opening = { name, promise: openNamed(name) };
    current = opening;
    // A failed open must not be remembered, or every later call would fail the same way.
    opening.promise.catch(() => {
      if (current === opening) current = null;
    });
  }
  return current.promise;
}

async function closeQuietly(opened: { promise: Promise<SQLite.SQLiteDatabase> }): Promise<void> {
  try {
    await (await opened.promise).closeAsync();
  } catch (error) {
    console.warn('Gagal menutup database', error);
  }
}

/** Chooses whose data the app reads and writes: a user id, or null for guest mode. */
export async function switchDatabaseOwner(userId: string | null): Promise<void> {
  const previous = current;
  owner = userId;
  if (previous && previous.name !== databaseNameFor(userId)) {
    current = null;
    await closeQuietly(previous);
  }
}

/**
 * The first time an account is used on this phone, it takes over what the phone kept in guest
 * mode, so choosing "Lanjut tanpa akun" and signing up later does not lose anything. The data is
 * moved, not copied: the next account on this phone does not get it.
 */
export async function claimGuestData(): Promise<void> {
  if (!owner) return;
  const target = await getDb();
  const claimed = await target.getFirstAsync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?',
    CLAIMED_KEY,
  );
  if (claimed) return;

  const guest = await openNamed(GUEST_DATABASE);
  try {
    const rows: Record<string, Record<string, SQLite.SQLiteBindValue>[]> = {};
    for (const [table, columns] of Object.entries(TABLES)) {
      rows[table] = await guest.getAllAsync(`SELECT ${columns.join(', ')} FROM ${table}`);
    }

    await target.withTransactionAsync(async () => {
      for (const [table, columns] of Object.entries(TABLES)) {
        const verb = table === 'settings' ? 'INSERT OR REPLACE' : 'INSERT';
        const sql = `${verb} INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`;
        for (const row of rows[table]) {
          await target.runAsync(sql, columns.map((column) => row[column] ?? null));
        }
      }
      await target.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', CLAIMED_KEY, '1');
    });

    // Only after the data is safely in the account's database is the guest copy removed.
    await guest.withTransactionAsync(async () => {
      for (const table of Object.keys(TABLES)) await guest.runAsync(`DELETE FROM ${table}`);
    });
  } finally {
    await guest.closeAsync();
  }
}

/** Deletes the database file of a user who deleted their account. Call after switching away. */
export async function deleteOwnerDatabase(userId: string): Promise<void> {
  const name = databaseNameFor(userId);
  if (current?.name === name) {
    const open = current;
    current = null;
    await closeQuietly(open);
  }
  await SQLite.deleteDatabaseAsync(name);
}
