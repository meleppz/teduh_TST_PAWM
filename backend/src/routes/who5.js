import { Router } from 'express';
import { z } from 'zod';

import { addDays } from '../utils/dates.js';
import { conflict, parse } from '../utils/errors.js';

export const WHO5_INTERVAL_DAYS = 14;
export const WHO5_LOW_THRESHOLD = 50;

const submitSchema = z.object({
  answers: z
    .array(z.number().int().min(0).max(5))
    .length(5, 'WHO-5 punya tepat 5 jawaban, masing-masing 0 sampai 5.'),
});

const toAssessment = (row) => ({
  id: row.id,
  score: row.score,
  createdAt: row.created_at,
  low: row.score <= WHO5_LOW_THRESHOLD,
});

/** WHO-5 well-being index (FR-15 to FR-17). */
export function who5Routes({ db }) {
  const router = Router();

  function latestOf(userId) {
    return db
      .prepare('SELECT * FROM who5_assessments WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(userId);
  }

  const nextAvailableAt = (latest) =>
    latest ? addDays(new Date(latest.created_at), WHO5_INTERVAL_DAYS) : null;

  router.get('/who5/status', (req, res) => {
    const latest = latestOf(req.user.id);
    const next = nextAvailableAt(latest);
    res.json({
      due: !next || next <= new Date(),
      nextAvailableAt: next && next > new Date() ? next.toISOString() : null,
      latest: latest ? toAssessment(latest) : null,
    });
  });

  router.get('/who5', (req, res) => {
    const rows = db
      .prepare('SELECT * FROM who5_assessments WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(req.user.id);
    res.json(rows.map(toAssessment));
  });

  router.post('/who5', (req, res) => {
    const { answers } = parse(submitSchema, req.body);

    // FR-16: once every 14 days.
    const next = nextAvailableAt(latestOf(req.user.id));
    if (next && next > new Date()) {
      throw conflict('WHO5_NOT_DUE', 'WHO-5 baru bisa diisi lagi setelah 14 hari.', {
        nextAvailableAt: next.toISOString(),
      });
    }

    // FR-15: the raw score (0-25) times 4 gives 0-100.
    const score = answers.reduce((sum, a) => sum + a, 0) * 4;
    const createdAt = new Date().toISOString();
    const result = db
      .prepare('INSERT INTO who5_assessments (user_id, score, answers, created_at) VALUES (?, ?, ?, ?)')
      .run(req.user.id, score, JSON.stringify(answers), createdAt);

    res.status(201).json({
      ...toAssessment({ id: Number(result.lastInsertRowid), score, created_at: createdAt }),
      // FR-17: the app shows the support suggestion when this is true (the "WellbeingLow" event).
      wellbeingLow: score <= WHO5_LOW_THRESHOLD,
      nextAvailableAt: addDays(new Date(createdAt), WHO5_INTERVAL_DAYS).toISOString(),
    });
  });

  return router;
}
