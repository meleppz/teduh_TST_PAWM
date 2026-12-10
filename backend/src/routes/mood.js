import { Router } from 'express';
import { z } from 'zod';

import { badRequest, conflict, notFound, parse } from '../utils/errors.js';
import { dayOf, daysAgo } from '../utils/dates.js';

// The same labels as the mobile app's check-in screen.
export const EMOTIONS = ['Senang', 'Tenang', 'Bersyukur', 'Cemas', 'Sedih', 'Marah', 'Lelah', 'Kesepian', 'Stres'];
export const CONTEXTS = ['Kuliah', 'Tugas', 'Keluarga', 'Teman', 'Tidur', 'Kesehatan', 'Keuangan'];

/** How many days back a check-in may be filled in afterwards (the app uses the same number). */
export const BACKFILL_DAYS = 14;
/** How long an offline edit or delete may take to reach the server. */
export const LATE_CHANGE_DAYS = 7;
/** A phone's clock may run a little ahead of the server's. */
const CLOCK_SKEW_MS = 60 * 60 * 1000;
const DAY_MS = 86_400_000;

/** When an edit or delete was made on the phone, if that was before it could be sent. */
const changedAt = z.iso.datetime({ offset: true }).optional();

const score = z.number().int().min(1, 'Skor harus 1 sampai 5.').max(5, 'Skor harus 1 sampai 5.');

const entryFields = {
  mood: score,
  energy: score.nullable(),
  emotions: z.array(z.enum(EMOTIONS)).max(EMOTIONS.length),
  contexts: z.array(z.enum(CONTEXTS)).max(CONTEXTS.length),
};

const createSchema = z.object({
  mood: entryFields.mood,
  energy: entryFields.energy.optional().default(null),
  emotions: entryFields.emotions.optional().default([]),
  contexts: entryFields.contexts.optional().default([]),
  /** When the check-in happened. The app sends it when it syncs a check-in made offline (FR-14). */
  recordedAt: z.iso.datetime({ offset: true }).optional(),
  /**
   * Only for a check-in filled in for an earlier day: when it was typed in. It can then still be
   * corrected on that day.
   */
  enteredAt: z.iso.datetime({ offset: true }).optional(),
});

const updateSchema = z
  .object({
    mood: entryFields.mood,
    energy: entryFields.energy,
    emotions: entryFields.emotions,
    contexts: entryFields.contexts,
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Kirim minimal satu kolom untuk diubah.');

const changeSchema = z.object({ changedAt });

const listSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
});

const averagesSchema = z.object({
  days: z.coerce.number().int().refine((n) => n === 7 || n === 30, 'days harus 7 atau 30.').optional().default(7),
});

const toEntry = (row) => ({
  id: row.id,
  mood: row.mood,
  energy: row.energy,
  emotions: JSON.parse(row.emotions),
  contexts: JSON.parse(row.contexts),
  day: row.day,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  enteredAt: row.entered_at ?? null,
});

/** Mood check-ins (FR-08 to FR-12). */
export function moodRoutes({ db, config }) {
  const router = Router();

  function ownEntry(req) {
    const row = db
      .prepare('SELECT * FROM mood_entries WHERE id = ? AND user_id = ?')
      .get(Number(req.params.id), req.user.id);
    if (!row) throw notFound('Check-in tidak ditemukan.');
    return row;
  }

  // FR-10: a check-in can only be changed or deleted on the day it was made. One filled in for an
  // earlier day counts as made on the day it was typed in, so a mistake can be fixed right away.
  // An app that was offline sends `changedAt`, so the rule applies to the moment of the change.
  function requireEditable(row, changedAt) {
    const at = changedAt ? new Date(changedAt) : new Date();
    if (at.getTime() > Date.now() + CLOCK_SKEW_MS) throw badRequest('changedAt tidak boleh di masa depan.');
    const day = dayOf(at, config.tzOffsetMinutes);
    const enteredDay = row.entered_at ? dayOf(new Date(row.entered_at), config.tzOffsetMinutes) : null;
    const tooLate = Date.now() - at.getTime() > LATE_CHANGE_DAYS * DAY_MS;
    if (tooLate || (row.day !== day && enteredDay !== day)) {
      throw conflict('ENTRY_LOCKED', 'Check-in hanya bisa diubah atau dihapus pada hari yang sama.');
    }
  }

  /** No check-ins from the future, and filling in afterwards only reaches a few days back. */
  function checkTimes(when, entered) {
    const latest = Date.now() + CLOCK_SKEW_MS;
    if (when.getTime() > latest || (entered && entered.getTime() > latest)) {
      throw badRequest('Waktu check-in tidak boleh di masa depan.');
    }
    if (!entered) return;
    const daysBack =
      (Date.parse(dayOf(entered, config.tzOffsetMinutes)) - Date.parse(dayOf(when, config.tzOffsetMinutes))) /
      DAY_MS;
    // One day of slack: the phone may be in WITA or WIT while the server counts days in WIB.
    if (daysBack < 0 || daysBack > BACKFILL_DAYS + 1) {
      throw badRequest(`Check-in hanya bisa diisi sampai ${BACKFILL_DAYS} hari ke belakang.`);
    }
  }

  router.post('/mood-entries', (req, res) => {
    const body = parse(createSchema, req.body);
    const when = body.recordedAt ? new Date(body.recordedAt) : new Date();
    const stamp = new Date().toISOString();

    if (body.enteredAt && !body.recordedAt) throw badRequest('enteredAt harus disertai recordedAt.');
    const entered = body.enteredAt ? new Date(body.enteredAt) : null;
    checkTimes(when, entered);

    // The app may send a check-in twice when a reply gets lost on the way back. The moment it
    // was recorded identifies it, so a repeat returns the stored check-in instead of a duplicate.
    if (body.recordedAt) {
      const existing = db
        .prepare('SELECT * FROM mood_entries WHERE user_id = ? AND created_at = ?')
        .get(req.user.id, when.toISOString());
      if (existing) return res.status(200).json(toEntry(existing));
    }

    const result = db
      .prepare(
        `INSERT INTO mood_entries (user_id, mood, energy, emotions, contexts, day, created_at, updated_at, entered_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        req.user.id,
        body.mood,
        body.energy,
        JSON.stringify(body.emotions),
        JSON.stringify(body.contexts),
        dayOf(when, config.tzOffsetMinutes),
        when.toISOString(),
        stamp,
        entered ? entered.toISOString() : null,
      );

    const row = db.prepare('SELECT * FROM mood_entries WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json(toEntry(row));
  });

  router.get('/mood-entries', (req, res) => {
    const query = parse(listSchema, req.query);
    const rows = db
      .prepare(
        `SELECT * FROM mood_entries
          WHERE user_id = ? AND day >= ? AND day <= ?
          ORDER BY created_at DESC LIMIT ?`,
      )
      .all(req.user.id, query.from ?? '0000-01-01', query.to ?? '9999-12-31', query.limit);
    res.json(rows.map(toEntry));
  });

  // Average mood per day for the last 7 or 30 days (FR-12). Declared before /:id.
  router.get('/mood-entries/daily-averages', (req, res) => {
    const { days } = parse(averagesSchema, req.query);
    const rows = db
      .prepare(
        `SELECT day, AVG(mood) AS average, COUNT(*) AS entries
           FROM mood_entries WHERE user_id = ? AND day >= ?
          GROUP BY day ORDER BY day`,
      )
      .all(req.user.id, daysAgo(new Date(), days - 1, config.tzOffsetMinutes));
    res.json({
      days,
      averages: rows.map((r) => ({ day: r.day, average: Math.round(r.average * 100) / 100, entries: r.entries })),
    });
  });

  router.get('/mood-entries/:id', (req, res) => {
    res.json(toEntry(ownEntry(req)));
  });

  router.patch('/mood-entries/:id', (req, res) => {
    const row = ownEntry(req);
    const body = parse(updateSchema, req.body);
    requireEditable(row, parse(changeSchema, req.body).changedAt);

    db.prepare(
      'UPDATE mood_entries SET mood = ?, energy = ?, emotions = ?, contexts = ?, updated_at = ? WHERE id = ?',
    ).run(
      body.mood ?? row.mood,
      body.energy === undefined ? row.energy : body.energy,
      body.emotions ? JSON.stringify(body.emotions) : row.emotions,
      body.contexts ? JSON.stringify(body.contexts) : row.contexts,
      new Date().toISOString(),
      row.id,
    );
    res.json(toEntry(db.prepare('SELECT * FROM mood_entries WHERE id = ?').get(row.id)));
  });

  router.delete('/mood-entries/:id', (req, res) => {
    const row = ownEntry(req);
    requireEditable(row, parse(changeSchema, req.query).changedAt);
    db.prepare('DELETE FROM mood_entries WHERE id = ?').run(row.id);
    res.status(204).end();
  });

  return router;
}
