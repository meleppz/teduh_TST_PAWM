import { Router } from 'express';
import { z } from 'zod';

import { notFound, parse } from '../utils/errors.js';

export const GROUP_SLUG = z
  .string()
  .regex(/^[a-z0-9-]{3,20}$/, 'Nama kelompok: huruf kecil, angka, dan "-", 3 sampai 20 karakter.');

const groupParam = z.object({ group: GROUP_SLUG });

/** The user decides which group may read their well-being summary (FR-05, UC-12). */
export function consentRoutes({ db }) {
  const router = Router();

  /** The groups consent can be given to: those with an active API key. */
  router.get('/consent-groups', (_req, res) => {
    const rows = db
      .prepare('SELECT DISTINCT group_slug FROM api_keys WHERE revoked_at IS NULL ORDER BY group_slug')
      .all();
    res.json(rows.map((r) => ({ group: r.group_slug })));
  });

  router.get('/consents', (req, res) => {
    const rows = db
      .prepare('SELECT group_slug, granted_at FROM consents WHERE user_id = ? AND revoked_at IS NULL ORDER BY granted_at')
      .all(req.user.id);
    res.json(rows.map((r) => ({ group: r.group_slug, grantedAt: r.granted_at })));
  });

  router.put('/consents/:group', (req, res) => {
    const { group } = parse(groupParam, req.params);
    // Only groups that hold an active API key can be given consent.
    if (!db.prepare('SELECT 1 FROM api_keys WHERE group_slug = ? AND revoked_at IS NULL').get(group)) {
      throw notFound('Kelompok ini belum terdaftar.');
    }

    const grantedAt = new Date().toISOString();
    db.prepare(
      `INSERT INTO consents (user_id, group_slug, granted_at, revoked_at) VALUES (?, ?, ?, NULL)
       ON CONFLICT (user_id, group_slug) DO UPDATE SET granted_at = excluded.granted_at, revoked_at = NULL`,
    ).run(req.user.id, group, grantedAt);

    // This is the "ConsentGranted" event.
    res.json({ group, granted: true, grantedAt });
  });

  router.delete('/consents/:group', (req, res) => {
    const { group } = parse(groupParam, req.params);
    const result = db
      .prepare(
        'UPDATE consents SET revoked_at = ? WHERE user_id = ? AND group_slug = ? AND revoked_at IS NULL',
      )
      .run(new Date().toISOString(), req.user.id, group);
    if (result.changes === 0) throw notFound('Tidak ada izin aktif untuk kelompok ini.');
    // This is the "ConsentRevoked" event.
    res.status(204).end();
  });

  return router;
}
