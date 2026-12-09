import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';

import { requireApiKey } from '../auth.js';
import { daysAgo } from '../utils/dates.js';
import { forbidden, HttpError, notFound, parse } from '../utils/errors.js';

import { CITIES } from './weather.js';

const periodSchema = z.object({
  days: z.coerce.number().int().min(1).max(90).optional().default(30),
});
const indexSchema = periodSchema.extend({ city: z.string().optional() });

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
  /**
   * The index over all users, or over the users of one city (only those who chose to share their
   * city). The same rule holds for both: a number is hidden below `minAggregateGroup` users.
   */
  function wellbeingIndex(days, city = null) {
    const fromDay = daysAgo(new Date(), days - 1, config.tzOffsetMinutes);
    // Midnight of that day in the app's time zone, written in UTC like the stored timestamps.
    const fromTime = new Date(Date.parse(`${fromDay}T00:00:00.000Z`) - config.tzOffsetMinutes * 60_000).toISOString();
    const inCity = (column) => (city ? `AND ${column} IN (SELECT id FROM users WHERE city = ?)` : '');
    const cityArgs = city ? [city] : [];

    // Each user counts once, so one very active user cannot dominate the numbers.
    const mood = db
      .prepare(
        `SELECT AVG(per_user) AS average, COUNT(*) AS users FROM (
           SELECT AVG(mood) AS per_user FROM mood_entries WHERE day >= ? ${inCity('user_id')} GROUP BY user_id)`,
      )
      .get(fromDay, ...cityArgs);
    const who5 = db
      .prepare(
        `SELECT AVG(score) AS average, COUNT(DISTINCT user_id) AS users FROM who5_assessments a
          WHERE created_at >= ? ${inCity('a.user_id')}
            AND created_at = (SELECT MAX(created_at) FROM who5_assessments WHERE user_id = a.user_id)`,
      )
      .get(fromTime, ...cityArgs);

    const enough = (metric) => metric.users >= config.minAggregateGroup;
    if (!enough(mood) && !enough(who5)) {
      return { periodDays: days, available: false, users: null, averageMood: null, averageWho5: null };
    }

    const { total } = db
      .prepare(
        `SELECT COUNT(*) AS total FROM (
           SELECT user_id FROM mood_entries WHERE day >= ? ${inCity('user_id')}
           UNION
           SELECT user_id FROM who5_assessments WHERE created_at >= ? ${inCity('user_id')}
         )`,
      )
      .get(fromDay, ...cityArgs, fromTime, ...cityArgs);

    return {
      periodDays: days,
      available: true,
      users: total,
      averageMood: enough(mood) ? round(mood.average) : null,
      averageWho5: enough(who5) ? round(who5.average) : null,
    };
  }

  router.get('/wellbeing-index', (req, res) => {
    const { days, city } = parse(indexSchema, req.query);
    if (city === undefined) return res.json(wellbeingIndex(days));
    if (!Object.hasOwn(CITIES, city)) throw notFound('Kota tidak ada di daftar.');
    res.json({ city, name: CITIES[city].name, ...wellbeingIndex(days, city) });
  });

  /**
   * Every city that has enough users to show a number. A city below the limit is left out, so the
   * list does not reveal that a small group exists there.
   */
  router.get('/wellbeing-index/cities', (req, res) => {
    const { days } = parse(periodSchema, req.query);
    const shared = db.prepare('SELECT DISTINCT city FROM users WHERE city IS NOT NULL ORDER BY city').all();
    const cities = shared
      .filter(({ city }) => Object.hasOwn(CITIES, city))
      .map(({ city }) => ({ city, name: CITIES[city].name, ...wellbeingIndex(days, city) }))
      .filter((entry) => entry.available)
      .map(({ city, name, users, averageMood, averageWho5 }) => ({ city, name, users, averageMood, averageWho5 }));
    res.json({ periodDays: days, cities });
  });

  return router;
}
