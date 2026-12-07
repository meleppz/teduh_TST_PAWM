import { Router } from 'express';
import { z } from 'zod';

import { badRequest, notFound, parse } from '../utils/errors.js';

const score = z.number().int().min(1).max(5);

const sessionSchema = z.object({
  techniqueId: z.string().min(1).max(60),
  /** The emotion picked on the Coping tab; empty when none was picked. */
  emotion: z.string().trim().max(30).optional().default(''),
  moodBefore: score,
  /** Null for a session that was cancelled (UC-08). */
  moodAfter: score.nullable().optional().default(null),
  completed: z.boolean(),
  /** When the session happened. The app sends it when it syncs a session made earlier. */
  recordedAt: z.iso.datetime({ offset: true }).optional(),
});

export const toTechnique = (row) => ({
  id: row.id,
  name: row.name,
  minutes: row.minutes,
  description: row.description,
  kind: row.kind,
});

/** Suggested first for each emotion while there are no results yet. Same table as the mobile app. */
const EMOTION_TECHNIQUES = {
  Cemas: ['napas-478', 'kembali-ke-sekitar', 'napas-pelan', 'periksa-pikiran', 'relaksasi-otot'],
  Sedih: ['jeda-untuk-diri', 'satu-langkah-kecil', 'sapa-satu-orang', 'tulis-lalu-lepaskan', 'periksa-pikiran'],
  Marah: ['redakan-amarah', 'napas-pelan'],
  Lelah: ['relaksasi-otot', 'satu-langkah-kecil'],
  Kesepian: ['sapa-satu-orang', 'jeda-untuk-diri'],
  Stres: ['relaksasi-otot', 'napas-pelan', 'periksa-pikiran', 'jeda-untuk-diri'],
};

/**
 * Techniques with finished sessions for this emotion come first, best average mood gain first.
 * Then the techniques that suit the emotion, and the rest in catalogue order.
 * Cancelled sessions do not count (UC-08).
 */
export function rankTechniques(db, userId, emotion) {
  const techniques = db.prepare('SELECT * FROM coping_techniques ORDER BY sort_order').all();

  const stats = new Map(
    emotion
      ? db
          .prepare(
            `SELECT technique_id, COUNT(*) AS total, AVG(mood_after - mood_before) AS gain
               FROM coping_sessions
              WHERE user_id = ? AND emotion = ? AND completed = 1 AND mood_after IS NOT NULL
              GROUP BY technique_id`,
          )
          .all(userId, emotion)
          .map((row) => [row.technique_id, row])
      : [],
  );

  const suited = Object.hasOwn(EMOTION_TECHNIQUES, emotion) ? EMOTION_TECHNIQUES[emotion] : [];
  // Position among the techniques that suit the emotion; all others tie behind them.
  const fit = (row) => (suited.includes(row.id) ? suited.indexOf(row.id) : suited.length);

  const ranked = [...techniques].sort((a, b) => {
    const sa = stats.get(a.id);
    const sb = stats.get(b.id);
    if (sa && sb) return sb.gain - sa.gain || sb.total - sa.total || a.sort_order - b.sort_order;
    if (sa) return -1;
    if (sb) return 1;
    return fit(a) - fit(b) || a.sort_order - b.sort_order;
  });

  return { ranked, stats };
}

/** Coping catalogue, sessions and personal recommendations (FR-25 to FR-28). */
export function copingRoutes({ db }) {
  const router = Router();

  router.get('/coping/techniques', (_req, res) => {
    res.json(db.prepare('SELECT * FROM coping_techniques ORDER BY sort_order').all().map(toTechnique));
  });

  router.post('/coping/sessions', (req, res) => {
    const body = parse(sessionSchema, req.body);
    if (!db.prepare('SELECT 1 FROM coping_techniques WHERE id = ?').get(body.techniqueId)) {
      throw notFound('Teknik coping tidak ditemukan.');
    }
    // FR-26: a finished session needs the mood after it.
    if (body.completed && body.moodAfter === null) {
      throw badRequest('Sesi yang selesai harus punya moodAfter.');
    }

    const createdAt = (body.recordedAt ? new Date(body.recordedAt) : new Date()).toISOString();

    // Sending the same session twice (a lost reply) returns the stored one, not a duplicate.
    if (body.recordedAt) {
      const existing = db
        .prepare('SELECT * FROM coping_sessions WHERE user_id = ? AND technique_id = ? AND created_at = ?')
        .get(req.user.id, body.techniqueId, createdAt);
      if (existing) {
        return res.status(200).json({
          id: existing.id,
          techniqueId: existing.technique_id,
          completed: existing.completed === 1,
          createdAt: existing.created_at,
          moodChange: existing.completed === 1 ? existing.mood_after - existing.mood_before : null,
        });
      }
    }

    const result = db
      .prepare(
        `INSERT INTO coping_sessions (user_id, technique_id, emotion, mood_before, mood_after, completed, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(req.user.id, body.techniqueId, body.emotion, body.moodBefore, body.moodAfter, body.completed ? 1 : 0, createdAt);

    res.status(201).json({
      id: Number(result.lastInsertRowid),
      techniqueId: body.techniqueId,
      completed: body.completed,
      createdAt,
      // FR-27: a finished session changes the next recommendation; a cancelled one does not.
      moodChange: body.completed ? body.moodAfter - body.moodBefore : null,
    });
  });

  /** Techniques ranked for one emotion by the user's own results (FR-28). */
  router.get('/coping/recommendations', (req, res) => {
    const emotion = String(req.query.emotion ?? '').trim();
    const { ranked, stats } = rankTechniques(db, req.user.id, emotion);

    res.json({
      emotion: emotion || null,
      sessionCount: [...stats.values()].reduce((sum, row) => sum + row.total, 0),
      techniques: ranked.map((row) => ({
        ...toTechnique(row),
        sessions: stats.get(row.id)?.total ?? 0,
        averageMoodChange: stats.has(row.id) ? Math.round(stats.get(row.id).gain * 100) / 100 : null,
      })),
    });
  });

  return router;
}
