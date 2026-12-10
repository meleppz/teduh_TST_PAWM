import { localDay } from '@/utils/date';

import { ApiError, NetworkError } from './api';
import { api } from './apiClient';
import { getDb } from './db';
import { getSetting, setSetting } from './settingsService';

/**
 * Optional backup of check-ins, WHO-5 results and coping sessions to the Teduh server (FR-14).
 * Signing in or registering turns it on, unless it was turned off on this phone before. It never
 * touches the journal.
 *
 * Everything is saved on the phone first, so the app works offline. The backup only catches up:
 * - `sync_map` remembers what was already sent, so nothing is sent twice;
 * - a check-in is sent with the moment it was made (`recordedAt`), which the server uses to
 *   ignore a repeat when a reply got lost;
 * - a failure never loses data: the item simply stays unsent and the next run tries again.
 */

const ENABLED_KEY = 'sync.enabled';
const SKIP = Symbol('skip');

export type SyncResult = {
  /** disabled: backup is off or nobody is signed in. offline: no connection. failed: the server refused or broke. */
  status: 'ok' | 'disabled' | 'offline' | 'failed';
  pushed: number;
  restored: number;
};

type Db = Awaited<ReturnType<typeof getDb>>;

/** Ends a run early. The unsent items stay unsent and are tried again next time. */
class StopSync extends Error {
  status: 'offline' | 'failed';

  constructor(status: 'offline' | 'failed') {
    super(status);
    this.status = status;
  }
}

let token: string | null = null;

/** The auth context sets this when someone signs in or out. */
export function setSyncToken(next: string | null): void {
  token = next;
}

export const isSyncEnabled = (): Promise<boolean> => getSetting<boolean>(ENABLED_KEY, false);

/**
 * Called on sign-in and registration: the backup is on unless it was turned off on this phone. Only
 * the setting changes here; the run starts once the token is set.
 */
export async function enableSyncUnlessTurnedOff(): Promise<void> {
  if ((await getSetting<boolean | null>(ENABLED_KEY, null)) === null) await setSetting(ENABLED_KEY, true);
}

const restoreListeners = new Set<() => void>();

/** Calls back after a run brought new data from the server. Returns the unsubscribe function. */
export function onRestored(listener: () => void): () => void {
  restoreListeners.add(listener);
  return () => void restoreListeners.delete(listener);
}

/** Turning it on first brings back what the server has, then sends what the phone has. */
export async function setSyncEnabled(enabled: boolean): Promise<SyncResult | null> {
  await setSetting(ENABLED_KEY, enabled);
  return enabled ? syncNow({ restore: true }) : null;
}

/**
 * Runs one server call. Returns SKIP when the server refused this one item for good (so it is
 * not retried forever) and throws StopSync when the whole run should stop.
 */
async function attempt<T>(call: () => Promise<T>): Promise<T | typeof SKIP> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof NetworkError) throw new StopSync('offline');
    if (error instanceof ApiError) {
      if (error.status === 401 || error.status === 429 || error.status >= 500) throw new StopSync('failed');
      return SKIP;
    }
    throw error;
  }
}

type MoodRow = {
  id: number;
  mood: number;
  energy: number | null;
  emotions: string;
  contexts: string;
  created_at: string;
  entered_at: string | null;
};

const moodBody = (row: MoodRow) => ({
  mood: row.mood,
  energy: row.energy,
  emotions: JSON.parse(row.emotions) as string[],
  contexts: JSON.parse(row.contexts) as string[],
});

const markSent = (db: Db, kind: string, localId: number, serverId: number | null) =>
  db.runAsync(
    'INSERT OR REPLACE INTO sync_map (kind, local_id, server_id, dirty) VALUES (?, ?, ?, 0)',
    kind,
    localId,
    serverId,
  );

/**
 * Sends one edit or delete. False means it was refused and has to stay waiting: the phone's version
 * is the right one, and a server that has not been updated yet may accept it later. A check-in that
 * is already gone from the server needs nothing more.
 */
async function sendChange(call: () => Promise<unknown>): Promise<boolean> {
  let gone = false;
  const sent = await attempt(() =>
    call().catch((error) => {
      gone = error instanceof ApiError && error.status === 404;
      throw error;
    }),
  );
  return sent !== SKIP || gone;
}

async function pushMoodDeletes(db: Db, t: string): Promise<number> {
  const rows = await db.getAllAsync<{ server_id: number; changed_at: string | null }>(
    "SELECT server_id, changed_at FROM sync_deletes WHERE kind = 'mood'",
  );
  let pushed = 0;
  for (const row of rows) {
    if (!(await sendChange(() => api.deleteMoodEntry(t, row.server_id, row.changed_at ?? undefined)))) continue;
    await db.runAsync("DELETE FROM sync_deletes WHERE kind = 'mood' AND server_id = ?", row.server_id);
    pushed += 1;
  }
  return pushed;
}

async function pushMoodCreates(db: Db, t: string): Promise<number> {
  const rows = await db.getAllAsync<MoodRow>(
    `SELECT m.* FROM mood_entries m
       LEFT JOIN sync_map s ON s.kind = 'mood' AND s.local_id = m.id
      WHERE s.local_id IS NULL ORDER BY m.created_at`,
  );
  for (const row of rows) {
    const sent = await attempt(() =>
      api.createMoodEntry(t, {
        ...moodBody(row),
        recordedAt: row.created_at,
        ...(row.entered_at ? { enteredAt: row.entered_at } : {}),
      }),
    );
    await markSent(db, 'mood', row.id, sent === SKIP ? null : sent.id);
  }
  return rows.length;
}

async function pushMoodEdits(db: Db, t: string): Promise<number> {
  const rows = await db.getAllAsync<MoodRow & { server_id: number; changed_at: string | null }>(
    `SELECT m.*, s.server_id, s.changed_at FROM mood_entries m
       JOIN sync_map s ON s.kind = 'mood' AND s.local_id = m.id
      WHERE s.dirty = 1 AND s.server_id IS NOT NULL`,
  );
  let pushed = 0;
  for (const row of rows) {
    const body = { ...moodBody(row), ...(row.changed_at ? { changedAt: row.changed_at } : {}) };
    if (!(await sendChange(() => api.updateMoodEntry(t, row.server_id, body)))) continue;
    // An edit made while this one was on its way has a newer time and stays waiting.
    await db.runAsync(
      "UPDATE sync_map SET dirty = 0 WHERE kind = 'mood' AND local_id = ? AND changed_at IS ?",
      row.id,
      row.changed_at,
    );
    pushed += 1;
  }
  return pushed;
}

/**
 * Only the newest unsent WHO-5 is sent: the server allows one every 14 days and stamps it with the
 * time it arrives, so older ones would be refused anyway. The server needs the five answers to
 * work out the score, which is why turning the backup on says so.
 */
async function pushAssessments(db: Db, t: string): Promise<number> {
  const rows = await db.getAllAsync<{ id: number; answers: string }>(
    `SELECT w.id, w.answers FROM wellbeing_assessments w
       LEFT JOIN sync_map s ON s.kind = 'who5' AND s.local_id = w.id
      WHERE s.local_id IS NULL ORDER BY w.created_at DESC`,
  );
  let sent = 0;
  for (const [index, row] of rows.entries()) {
    const answers = JSON.parse(row.answers) as number[];
    if (index > 0 || answers.length !== 5) {
      await markSent(db, 'who5', row.id, null);
      continue;
    }
    const result = await attempt(() => api.createAssessment(t, answers));
    await markSent(db, 'who5', row.id, result === SKIP ? null : result.id);
    sent += 1;
  }
  return sent;
}

async function pushCopingSessions(db: Db, t: string): Promise<number> {
  const rows = await db.getAllAsync<{
    id: number;
    technique_id: string;
    emotion: string;
    mood_before: number;
    mood_after: number | null;
    completed: number;
    created_at: string;
  }>(
    `SELECT c.* FROM coping_sessions c
       LEFT JOIN sync_map s ON s.kind = 'coping' AND s.local_id = c.id
      WHERE s.local_id IS NULL ORDER BY c.created_at`,
  );
  let pushed = 0;
  for (const row of rows) {
    const sent = await attempt(() =>
      api.createCopingSession(t, {
        techniqueId: row.technique_id,
        emotion: row.emotion,
        moodBefore: row.mood_before,
        moodAfter: row.mood_after,
        completed: row.completed === 1,
        recordedAt: row.created_at,
      }),
    );
    // Refused sessions stay unsent and are tried again: a server that has not been updated yet
    // does not know a newer technique, but will later.
    if (sent === SKIP) continue;
    await markSent(db, 'coping', row.id, sent.id);
    pushed += 1;
  }
  return pushed;
}

/**
 * Brings back check-ins and WHO-5 results the server has but this phone does not, for example
 * after signing in on a new phone. Coping sessions and journal notes cannot be brought back: the
 * server has no list of sessions, and the journal is never sent.
 */
async function restoreFromServer(db: Db, t: string): Promise<number> {
  let restored = 0;

  const known = async (kind: string) =>
    new Set(
      (
        await db.getAllAsync<{ server_id: number }>(
          'SELECT server_id FROM sync_map WHERE kind = ? AND server_id IS NOT NULL',
          kind,
        )
      ).map((row) => row.server_id),
    );

  const moods = await attempt(() => api.listMoodEntries(t));
  if (moods !== SKIP) {
    const have = await known('mood');
    // Deleted here but not yet on the server: it must not come back.
    const deleted = await db.getAllAsync<{ server_id: number }>("SELECT server_id FROM sync_deletes WHERE kind = 'mood'");
    for (const row of deleted) have.add(row.server_id);
    const missing = moods.filter((entry) => !have.has(entry.id));
    let added = 0;
    await db.withTransactionAsync(async () => {
      for (const entry of missing) {
        // Already on the phone but not marked as sent, because the reply got lost: link, don't copy.
        const local = await db.getFirstAsync<MoodRow>('SELECT * FROM mood_entries WHERE created_at = ?', entry.createdAt);
        if (local) {
          await markSent(db, 'mood', local.id, entry.id);
          // Changed on the phone since then: send that change.
          const same =
            JSON.stringify(moodBody(local)) ===
            JSON.stringify({ mood: entry.mood, energy: entry.energy, emotions: entry.emotions, contexts: entry.contexts });
          if (!same) {
            await db.runAsync("UPDATE sync_map SET dirty = 1 WHERE kind = 'mood' AND local_id = ?", local.id);
          }
          continue;
        }
        added += 1;
        const result = await db.runAsync(
          `INSERT INTO mood_entries (mood, energy, emotions, contexts, day, created_at, entered_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          entry.mood,
          entry.energy,
          JSON.stringify(entry.emotions),
          JSON.stringify(entry.contexts),
          localDay(new Date(entry.createdAt)),
          entry.createdAt,
          entry.enteredAt ?? null,
        );
        await markSent(db, 'mood', result.lastInsertRowId, entry.id);
      }
    });
    restored += added;
  }

  const assessments = await attempt(() => api.listAssessments(t));
  if (assessments !== SKIP) {
    const have = await known('who5');
    const missing = assessments.filter((item) => !have.has(item.id));
    let added = 0;
    await db.withTransactionAsync(async () => {
      for (const item of missing) {
        // The server stamps its own time, so a result sent from here is recognised by score and day.
        const unsent = await db.getAllAsync<{ id: number; created_at: string }>(
          `SELECT w.id, w.created_at FROM wellbeing_assessments w
             LEFT JOIN sync_map s ON s.kind = 'who5' AND s.local_id = w.id
            WHERE s.local_id IS NULL AND w.score = ?`,
          item.score,
        );
        const local = unsent.find((row) => Math.abs(Date.parse(row.created_at) - Date.parse(item.createdAt)) < 86_400_000);
        if (local) {
          await markSent(db, 'who5', local.id, item.id);
          continue;
        }
        added += 1;
        // The server keeps the score but does not send the answers back.
        const result = await db.runAsync(
          'INSERT INTO wellbeing_assessments (score, answers, created_at) VALUES (?, ?, ?)',
          item.score,
          '[]',
          item.createdAt,
        );
        await markSent(db, 'who5', result.lastInsertRowId, item.id);
      }
    });
    restored += added;
  }

  return restored;
}

async function run(options: { restore: boolean }): Promise<SyncResult> {
  const t = token;
  const result: SyncResult = { status: 'ok', pushed: 0, restored: 0 };

  try {
    if (!t || !(await isSyncEnabled())) return { ...result, status: 'disabled' };
    const db = await getDb();
    if (options.restore) {
      result.restored = await restoreFromServer(db, t);
      if (result.restored > 0) restoreListeners.forEach((listener) => listener());
    }
    result.pushed += await pushMoodDeletes(db, t);
    result.pushed += await pushMoodCreates(db, t);
    result.pushed += await pushMoodEdits(db, t);
    result.pushed += await pushAssessments(db, t);
    result.pushed += await pushCopingSessions(db, t);
  } catch (error) {
    if (error instanceof StopSync) {
      result.status = error.status;
    } else {
      console.warn('Cadangan ke server gagal', error);
      result.status = 'failed';
    }
  }
  return result;
}

let running: Promise<SyncResult> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Runs the backup now. Runs never overlap: a second call waits for the first to finish. */
export async function syncNow(options: { restore?: boolean } = {}): Promise<SyncResult> {
  while (running) await running;
  const current = run({ restore: options.restore ?? false }).finally(() => {
    if (running === current) running = null;
  });
  running = current;
  return current;
}

// Remembered until the run starts, so a later request without it does not drop it.
let restoreWanted = false;

/**
 * Asks for a backup soon, without waiting for it. Many requests in a row become one run. Pass
 * `restore` to also bring back what the server has.
 */
export function requestSync(delayMs = 1500, { restore = false } = {}): void {
  if (!token) return;
  restoreWanted = restoreWanted || restore;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    const wanted = restoreWanted;
    restoreWanted = false;
    void syncNow({ restore: wanted });
  }, delayMs);
}

/** A check-in that was already sent was edited on the phone: send the change too. */
export async function markMoodEdited(localId: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "UPDATE sync_map SET dirty = 1, changed_at = ? WHERE kind = 'mood' AND local_id = ? AND server_id IS NOT NULL",
    new Date().toISOString(),
    localId,
  );
  requestSync();
}

/** A check-in was deleted on the phone: if it was sent, delete it on the server as well. */
export async function markMoodDeleted(localId: number): Promise<void> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ server_id: number | null }>(
    "SELECT server_id FROM sync_map WHERE kind = 'mood' AND local_id = ?",
    localId,
  );
  if (row?.server_id != null) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sync_deletes (kind, server_id, changed_at) VALUES ('mood', ?, ?)",
      row.server_id,
      new Date().toISOString(),
    );
  }
  await db.runAsync("DELETE FROM sync_map WHERE kind = 'mood' AND local_id = ?", localId);
  requestSync();
}
