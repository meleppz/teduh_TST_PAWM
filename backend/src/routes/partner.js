import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';

import { requireApiKey } from '../auth.js';
import { daysAgo } from '../utils/dates.js';
import { forbidden, HttpError, parse } from '../utils/errors.js';

const periodSchema = z.object({
  days: z.coerce.number().int().min(1).max(90).optional().default(30),
});

const round = (value) => (value === null || value === undefined ? null : Math.round(value * 100) / 100);

/**
 * The API other groups use, authenticated with X-API-Key (FR-04, FR-35, FR-18).
 * 401 = bad key, 403 = no consent, 429 = too many calls (FR-07).
 */
export function partnerRoutes({ db, config }) {
  const router = Router();

  router.use(requireApiKey(db));

  router.use(
    rateLimit({
      windowMs: 60_000,
      limit: config.partnerRateLimitPerMinute,
      keyGenerator: (req) => req.partner.id,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      validate: false,
      handler: (_req, _res, next) =>
        next(new HttpError(429, 'RATE_LIMITED', 'Terlalu banyak permintaan. Coba lagi sebentar.')),
    }),
  );

  // Access log: which group called which endpoint and the result. No health data (UC-14).
  const logAccess = db.prepare('INSERT INTO access_logs (group_slug, endpoint, status, created_at) VALUES (?, ?, ?, ?)');
  router.use((req, res, next) => {
    res.on('finish', () => {
      logAccess.run(req.partner.group, `${req.method} ${req.route?.path ?? req.path}`, res.statusCode, new Date().toISOString());
    });
    next();
  });

  /** Mean mood of the last 7 days, last WHO-5 score and when the data last changed (FR-35). */
  router.get('/users/:userId/wellbeing-summary', (req, res) => {
    const { userId } = req.params;

    // Unknown users and users without consent look the same, so ids cannot be probed.
    const allowed = db
      .prepare(
        `SELECT 1 FROM consents c JOIN users u ON u.id = c.user_id
          WHERE c.user_id = ? AND c.group_slug = ? AND c.revoked_at IS NULL`,
      )
      .get(userId, req.partner.group);
    if (!allowed) {
      throw forbidden('CONSENT_REQUIRED', 'Pengguna belum memberi izin kepada kelompokmu.');
    }

    const mood = db
      .prepare('SELECT AVG(mood) AS average, MAX(updated_at) AS updated FROM mood_entries WHERE user_id = ? AND day >= ?')
      .get(userId, daysAgo(new Date(), 6, config.tzOffsetMinutes));
    const who5 = db
      .prepare('SELECT score, created_at FROM who5_assessments WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(userId);

    const updatedAt = [mood.updated, who5?.created_at].filter(Boolean).sort().at(-1) ?? null;
    res.json({
      userId,
      averageMood7Days: round(mood.average),
      latestWho5Score: who5?.score ?? null,
      updatedAt,
    });
  });

  /**
   * Anonymous well-being index over all users (FR-18). Each average is hidden unless at least
   * `minAggregateGroup` users contribute to that average, so no individual can be recognised.
   */
  router.get('/wellbeing-index', (req, res) => {
    const { days } = parse(periodSchema, req.query);
    const fromDay = daysAgo(new Date(), days - 1, config.tzOffsetMinutes);
    // Midnight of that day in the app's time zone, written in UTC like the stored timestamps.
    const fromTime = new Date(Date.parse(`${fromDay}T00:00:00.000Z`) - config.tzOffsetMinutes * 60_000).toISOString();

    // Each user counts once, so one very active user cannot dominate the numbers.
    const mood = db
      .prepare(
        `SELECT AVG(per_user) AS average, COUNT(*) AS users FROM (
           SELECT AVG(mood) AS per_user FROM mood_entries WHERE day >= ? GROUP BY user_id)`,
      )
      .get(fromDay);
    const who5 = db
      .prepare(
        `SELECT AVG(score) AS average, COUNT(DISTINCT user_id) AS users FROM who5_assessments a
          WHERE created_at >= ?
            AND created_at = (SELECT MAX(created_at) FROM who5_assessments WHERE user_id = a.user_id)`,
      )
      .get(fromTime);

    const enough = (metric) => metric.users >= config.minAggregateGroup;
    if (!enough(mood) && !enough(who5)) {
      return res.json({ periodDays: days, available: false, users: null, averageMood: null, averageWho5: null });
    }

    const { total } = db
      .prepare(
        `SELECT COUNT(*) AS total FROM (
           SELECT user_id FROM mood_entries WHERE day >= ?
           UNION
           SELECT user_id FROM who5_assessments WHERE created_at >= ?
         )`,
      )
      .get(fromDay, fromTime);

    res.json({
      periodDays: days,
      available: true,
      users: total,
      averageMood: enough(mood) ? round(mood.average) : null,
      averageWho5: enough(who5) ? round(who5.average) : null,
    });
  });

  return router;
}
