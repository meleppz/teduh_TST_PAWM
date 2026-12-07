import { Router } from 'express';
import { z } from 'zod';

import { conflict, notFound, parse } from '../utils/errors.js';
import { dayOf, daysAgo } from '../utils/dates.js';

// The same labels as the mobile app's check-in screen.
export const EMOTIONS = ['Senang', 'Tenang', 'Bersyukur', 'Cemas', 'Sedih', 'Marah', 'Lelah', 'Kesepian', 'Stres'];
export const CONTEXTS = ['Kuliah', 'Tugas', 'Keluarga', 'Teman', 'Tidur', 'Kesehatan', 'Keuangan'];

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
});

/** Mood check-ins (FR-08 to FR-12). */
export function moodRoutes({ db, config }) {
  const router = Router();
  const today = () => dayOf(new Date(), config.tzOffsetMinutes);

  function ownEntry(req) {
    const row = db
      .prepare('SELECT * FROM mood_entries WHERE id = ? AND user_id = ?')
      .get(Number(req.params.id), req.user.id);
    if (!row) throw notFound('Check-in tidak ditemukan.');
    return row;
  }

  // FR-10: a check-in can only be changed or deleted on the day it was made.
  function requireToday(row) {
    if (row.day !== today()) {
      throw conflict('ENTRY_LOCKED', 'Check-in hanya bisa diubah atau dihapus pada hari yang sama.');
    }
  }

  router.post('/mood-entries', (req, res) => {
    const body = parse(createSchema, req.body);
    const when = body.recordedAt ? new Date(body.recordedAt) : new Date();
    const stamp = new Date().toISOString();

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
        `INSERT INTO mood_entries (user_id, mood, energy, emotions, contexts, day, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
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
    requireToday(row);
    const body = parse(updateSchema, req.body);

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
    requireToday(row);
    db.prepare('DELETE FROM mood_entries WHERE id = ?').run(row.id);
    res.status(204).end();
  });

  return router;
}
