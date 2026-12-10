import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    display_name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    -- Only set when the user chooses to count in their city's anonymous statistics.
    city TEXT,
    -- Set when the user opens the link sent to their email. NULL = not verified.
    email_verified_at TEXT,
    -- 0 for an account that was born through the shared login and has no password yet.
    has_password INTEGER NOT NULL DEFAULT 1,
    -- Goes up when the password is changed or reset, which ends every older login.
    token_version INTEGER NOT NULL DEFAULT 0
  );

  -- One-time links to set a new password. Only a hash of the token is stored.
  CREATE TABLE IF NOT EXISTS password_resets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT
  );

  -- One-time links that prove an email address is the user's. Only a hash of the token is stored.
  CREATE TABLE IF NOT EXISTS email_verifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_email_verifications_user ON email_verifications (user_id, created_at);

  -- Shared account: which user here is which user at Healthify or TidurKu.
  CREATE TABLE IF NOT EXISTS federation_links (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    issuer TEXT NOT NULL,
    subject TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (issuer, subject),
    UNIQUE (user_id, issuer)
  );

  -- Where the user chose "link to Healthify / TidurKu". Without it no assertion is issued.
  CREATE TABLE IF NOT EXISTS federation_audiences (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    audience TEXT NOT NULL,
    granted_at TEXT NOT NULL,
    PRIMARY KEY (user_id, audience)
  );

  -- Assertions already used, so none works twice. Rows expire after five minutes.
  CREATE TABLE IF NOT EXISTS federation_jti (
    jti TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS mood_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mood INTEGER NOT NULL CHECK (mood BETWEEN 1 AND 5),
    energy INTEGER CHECK (energy IS NULL OR energy BETWEEN 1 AND 5),
    emotions TEXT NOT NULL DEFAULT '[]',
    contexts TEXT NOT NULL DEFAULT '[]',
    day TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    -- Only for a check-in filled in for an earlier day: when it was actually typed in.
    entered_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_mood_user_day ON mood_entries (user_id, day);

  CREATE TABLE IF NOT EXISTS who5_assessments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
    answers TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_who5_user ON who5_assessments (user_id, created_at);

  CREATE TABLE IF NOT EXISTS coping_techniques (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    minutes INTEGER NOT NULL,
    description TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('guided', 'journal')),
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS coping_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    technique_id TEXT NOT NULL REFERENCES coping_techniques(id),
    emotion TEXT NOT NULL DEFAULT '',
    mood_before INTEGER NOT NULL CHECK (mood_before BETWEEN 1 AND 5),
    mood_after INTEGER CHECK (mood_after IS NULL OR mood_after BETWEEN 1 AND 5),
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_coping_user_emotion ON coping_sessions (user_id, emotion);

  CREATE TABLE IF NOT EXISTS consents (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    group_slug TEXT NOT NULL,
    granted_at TEXT NOT NULL,
    revoked_at TEXT,
    PRIMARY KEY (user_id, group_slug)
  );

  CREATE TABLE IF NOT EXISTS api_keys (
    id TEXT PRIMARY KEY,
    group_slug TEXT NOT NULL,
    key_hash TEXT NOT NULL UNIQUE,
    key_prefix TEXT NOT NULL,
    created_at TEXT NOT NULL,
    revoked_at TEXT
  );

  -- Who called which endpoint and with what result. Never stores health data.
  CREATE TABLE IF NOT EXISTS access_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_slug TEXT NOT NULL,
    endpoint TEXT NOT NULL,
    status INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
`;

/** Same catalogue as the mobile app, so recommendations match on both sides (FR-25). */
const TECHNIQUES = [
  ['napas-478', 'Napas 4–7–8', 2, 'Memberi ruang untuk melambat. Ikuti senyamannya.', 'guided', 1],
  ['kembali-ke-sekitar', 'Kembali ke sekitar', 3, 'Perhatikan hal-hal yang bisa kamu lihat dan rasakan.', 'guided', 2],
  ['tulis-lalu-lepaskan', 'Tulis, lalu lepaskan', 5, 'Tuang isi kepala ke catatan pribadi.', 'journal', 3],
  ['relaksasi-otot', 'Relaksasi otot', 5, 'Tegangkan lalu lemaskan tubuh, bagian demi bagian.', 'guided', 4],
  ['napas-pelan', 'Napas pelan', 5, 'Tarik 5 hitungan, embuskan 5 hitungan. Tanpa menahan napas.', 'guided', 5],
  ['satu-langkah-kecil', 'Satu langkah kecil', 3, 'Pilih satu hal ringan yang tertunda, lalu mulai.', 'guided', 6],
  ['jeda-untuk-diri', 'Jeda untuk diri sendiri', 5, 'Bersikap lebih lembut ke diri sendiri saat lagi berat.', 'guided', 7],
  ['periksa-pikiran', 'Periksa pikiran', 5, 'Lihat lagi pikiran yang bikin cemas atau berat.', 'guided', 8],
  ['sapa-satu-orang', 'Sapa satu orang', 3, 'Terhubung lagi lewat satu pesan pendek.', 'guided', 9],
  ['redakan-amarah', 'Redakan amarah', 3, 'Beri jarak sebentar sebelum bereaksi.', 'guided', 10],
];

/** Columns added after the first release: a database that already exists gets them here. */
function addMissingColumns(db) {
  const columns = db.prepare('PRAGMA table_info(mood_entries)').all();
  if (!columns.some((column) => column.name === 'entered_at')) {
    db.exec('ALTER TABLE mood_entries ADD COLUMN entered_at TEXT');
  }
  const userColumns = db.prepare('PRAGMA table_info(users)').all();
  if (!userColumns.some((column) => column.name === 'city')) {
    db.exec('ALTER TABLE users ADD COLUMN city TEXT');
  }
  if (!userColumns.some((column) => column.name === 'email_verified_at')) {
    db.exec('ALTER TABLE users ADD COLUMN email_verified_at TEXT');
  }
  if (!userColumns.some((column) => column.name === 'has_password')) {
    db.exec('ALTER TABLE users ADD COLUMN has_password INTEGER NOT NULL DEFAULT 1');
  }
  if (!userColumns.some((column) => column.name === 'token_version')) {
    db.exec('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0');
  }
}

/** Opens (and prepares) the SQLite database. Use ':memory:' in tests. */
export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  addMissingColumns(db);

  const insert = db.prepare(
    'INSERT OR IGNORE INTO coping_techniques (id, name, minutes, description, kind, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
  );
  for (const technique of TECHNIQUES) insert.run(...technique);
  return db;
}

/** Runs `work` inside one transaction. */
export function transaction(db, work) {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
