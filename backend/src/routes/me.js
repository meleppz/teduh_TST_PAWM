import { Router } from 'express';

import { notFound } from '../utils/errors.js';

import { publicUser } from './auth.js';

export function meRoutes({ db }) {
  const router = Router();

  router.get('/me', (req, res) => {
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!row) throw notFound('Akun tidak ditemukan.');
    res.json(publicUser(row));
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
