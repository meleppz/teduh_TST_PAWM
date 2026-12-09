import { Router } from 'express';
import { z } from 'zod';

import { notFound, parse } from '../utils/errors.js';

import { publicUser } from './auth.js';
import { CITIES } from './weather.js';

const citySchema = z.object({
  city: z
    .string()
    .nullable()
    .refine((value) => value === null || Object.hasOwn(CITIES, value), 'Kota tidak ada di daftar.'),
});

export function meRoutes({ db }) {
  const router = Router();

  router.get('/me', (req, res) => {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!row) throw notFound('Akun tidak ditemukan.');
    res.json(publicUser(row));
  });

  /** The city the user shares for anonymous city statistics, or null (the default: not shared). */
  router.get('/me/city', (req, res) => {
    const row = db.prepare('SELECT city FROM users WHERE id = ?').get(req.user.id);
    if (!row) throw notFound('Akun tidak ditemukan.');
    res.json({ city: row.city });
  });

  /** Opt in to a city's statistics with a city id, or opt out with null. */
  router.put('/me/city', (req, res) => {
    const { city } = parse(citySchema, req.body);
    db.prepare('UPDATE users SET city = ? WHERE id = ?').run(city, req.user.id);
    res.json({ city });
  });

  /**
   * Deletes the account and, through ON DELETE CASCADE, every check-in, WHO-5 result,
   * coping session and consent of that user (FR-06).
   */
  router.delete('/me', (req, res) => {
    db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);
    res.status(204).end();
  });

  return router;
}
