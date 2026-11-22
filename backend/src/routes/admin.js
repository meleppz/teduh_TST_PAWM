import { randomUUID } from 'node:crypto';

import { Router } from 'express';
import { z } from 'zod';

import { generateApiKey } from '../auth.js';
import { notFound, parse } from '../utils/errors.js';

import { GROUP_SLUG } from './consents.js';

const createSchema = z.object({ group: GROUP_SLUG });

/** Admin only: issue and revoke one API key per group (FR-03, UC-16). */
export function adminRoutes({ db }) {
  const router = Router();

  router.get('/admin/api-keys', (_req, res) => {
    const rows = db.prepare('SELECT * FROM api_keys ORDER BY created_at DESC').all();
    res.json(
      rows.map((r) => ({
        id: r.id,
        group: r.group_slug,
        keyPrefix: r.key_prefix,
        createdAt: r.created_at,
        revokedAt: r.revoked_at,
      })),
    );
  });

  router.post('/admin/api-keys', (req, res) => {
    const { group } = parse(createSchema, req.body);
    const { key, hash, prefix } = generateApiKey();
    const id = randomUUID();
    const createdAt = new Date().toISOString();

    db.prepare('INSERT INTO api_keys (id, group_slug, key_hash, key_prefix, created_at) VALUES (?, ?, ?, ?, ?)').run(
      id,
      group,
      hash,
      prefix,
      createdAt,
    );

    // The key is shown only now. Only its hash is stored.
    res.status(201).json({ id, group, apiKey: key, createdAt });
  });

  router.delete('/admin/api-keys/:id', (req, res) => {
    const result = db
      .prepare('UPDATE api_keys SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
      .run(new Date().toISOString(), req.params.id);
    if (result.changes === 0) throw notFound('API key tidak ditemukan atau sudah dicabut.');
    res.status(204).end();
  });

  return router;
}
