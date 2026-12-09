import { randomUUID } from 'node:crypto';

import { Router } from 'express';
import { z } from 'zod';

import { hashPassword, signToken, verifyPassword } from '../auth.js';
import { transaction } from '../db.js';
import { conflict, parse, unauthorized } from '../utils/errors.js';
import { sendVerification } from './emailVerification.js';

export const passwordSchema = z
  .string()
  .min(8, 'Kata sandi minimal 8 karakter.')
  .max(72)
  .regex(/[A-Za-z]/, 'Kata sandi harus mengandung huruf.')
  .regex(/\d/, 'Kata sandi harus mengandung angka.');

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(120),
  password: passwordSchema,
  displayName: z.string().trim().max(40).optional().default(''),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

const publicUser = (row) => ({
  id: row.id,
  email: row.email,
  displayName: row.display_name,
  role: row.role,
  emailVerified: Boolean(row.email_verified_at),
  hasPassword: row.has_password !== 0,
});

/** Registration and login (FR-01). The token carries the role (FR-02). */
export function authRoutes(ctx) {
  const { db, config } = ctx;
  const router = Router();

  router.post('/auth/register', async (req, res) => {
    const body = parse(registerSchema, req.body);
    // Hashed first: with no `await` between the check and the insert, two requests for the same
    // email cannot both pass the check.
    const passwordHash = await hashPassword(body.password);
    const existing = db.prepare('SELECT id, has_password, email_verified_at FROM users WHERE email = ?').get(body.email);
    // An account that only exists because of the shared login, with no password and an unverified email,
    // has not been claimed by anyone: a real sign-up for that email wins and replaces it (shared-account rules).
    const unclaimed = existing && existing.has_password === 0 && !existing.email_verified_at;
    if (existing && !unclaimed) throw conflict('EMAIL_TAKEN', 'Email ini sudah terdaftar.');

    const id = randomUUID();
    transaction(db, () => {
      if (unclaimed) db.prepare('DELETE FROM users WHERE id = ?').run(existing.id);
      db.prepare(
        'INSERT INTO users (id, email, password_hash, role, display_name, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(id, body.email, passwordHash, 'user', body.displayName, new Date().toISOString());
    });

    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    sendVerification(ctx, row).catch((error) => console.error('Verification email failed:', error.message));
    res.status(201).json({ token: signToken(config, row), user: publicUser(row) });
  });

  router.post('/auth/login', async (req, res) => {
    const body = parse(loginSchema, req.body);
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(body.email);
    // The same message for "no such email" and "wrong password", so emails cannot be probed.
    if (!row || !(await verifyPassword(body.password, row.password_hash))) {
      throw unauthorized('Email atau kata sandi salah.');
    }
    res.json({ token: signToken(config, row), user: publicUser(row) });
  });

  return router;
}

export { publicUser };
