import { createHash, randomBytes } from 'node:crypto';

import { Router } from 'express';
import { z } from 'zod';

import { HttpError, parse } from '../utils/errors.js';

const TOKEN_HOURS = 24;
const MAX_PER_HOUR = 3;
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

const invalidLink = () =>
  new HttpError(400, 'VERIFICATION_INVALID', 'Tautan verifikasi tidak valid, sudah dipakai, atau sudah kedaluwarsa.');

/**
 * Creates a one-time link for the user's current email and mails it.
 * At most 3 per hour per user. Returns false when nothing was sent (already verified, or too often).
 */
export async function sendVerification({ db, config, mailer }, user) {
  if (user.email_verified_at) return false;
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const recent = db
    .prepare('SELECT COUNT(*) AS n FROM email_verifications WHERE user_id = ? AND created_at > ?')
    .get(user.id, since).n;
  if (recent >= MAX_PER_HOUR) return false;

  const token = randomBytes(32).toString('hex');
  const now = new Date();
  db.prepare(
    'INSERT INTO email_verifications (user_id, token_hash, email, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
  ).run(user.id, sha256(token), user.email, now.toISOString(), new Date(now.getTime() + TOKEN_HOURS * 3_600_000).toISOString());

  await mailer.send({
    to: user.email,
    subject: 'Verifikasi email Teduh',
    text:
      'Halo! Buka tautan ini untuk memastikan email ini milikmu:\n\n' +
      `${config.publicUrl}/api/auth/email/verify?token=${token}\n\n` +
      `Tautan berlaku ${TOKEN_HOURS} jam dan hanya bisa dipakai sekali. Kalau bukan kamu yang mendaftar, abaikan saja.`,
  });
  return true;
}

const PAGE = (token) => `<!doctype html><html lang="id"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Verifikasi email Teduh</title>
<style>body{font-family:system-ui,sans-serif;background:#F1FAFA;color:#0F4C55;display:grid;place-items:center;min-height:100vh;margin:0}
main{background:#fff;border-radius:24px;padding:32px;max-width:360px;text-align:center;box-shadow:0 8px 24px rgba(15,76,85,.1)}
button{background:#0F7A88;color:#fff;border:0;border-radius:999px;padding:12px 24px;font-size:16px;cursor:pointer}</style>
<main><h1>Verifikasi email</h1><p id="msg">Tekan tombol untuk memastikan email ini milikmu.</p>
<button id="go">Verifikasi emailku</button></main>
<script>
document.getElementById('go').onclick = async () => {
  const msg = document.getElementById('msg'), btn = document.getElementById('go');
  btn.disabled = true;
  try {
    const res = await fetch('/api/auth/email/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: ${JSON.stringify(token)} }) });
    msg.textContent = res.ok ? 'Email terverifikasi. Kamu bisa kembali ke aplikasi.' : 'Tautan tidak valid, sudah dipakai, atau sudah kedaluwarsa.';
    if (res.ok) btn.remove(); else btn.disabled = false;
  } catch { msg.textContent = 'Tidak bisa terhubung. Coba lagi.'; btn.disabled = false; }
};
</script></html>`;

const tokenSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/, 'Token tidak valid.') });

/** Public part: the page behind the emailed link, and the call that consumes the token. */
export function emailVerificationRoutes({ db }) {
  const router = Router();

  // Opening the link only shows a button; the token is spent by the POST, so mail scanners cannot burn it.
  router.get('/auth/email/verify', (req, res) => {
    const token = String(req.query.token ?? '');
    res.type('html').send(PAGE(/^[a-f0-9]{64}$/.test(token) ? token : ''));
  });

  router.post('/auth/email/verify', (req, res) => {
    let body;
    try {
      body = parse(tokenSchema, req.body);
    } catch {
      throw invalidLink();
    }
    const row = db
      .prepare(
        `SELECT v.id, v.user_id, v.email, v.expires_at, v.used_at, u.email AS current_email
         FROM email_verifications v JOIN users u ON u.id = v.user_id WHERE v.token_hash = ?`,
      )
      .get(createHash('sha256').update(body.token).digest('hex'));
    const now = new Date().toISOString();
    // A link for an old email address stops working once the email changed.
    if (!row || row.used_at || row.expires_at <= now || row.email !== row.current_email) throw invalidLink();

    db.exec('BEGIN');
    try {
      db.prepare('UPDATE email_verifications SET used_at = ? WHERE id = ?').run(now, row.id);
      db.prepare('UPDATE users SET email_verified_at = ? WHERE id = ?').run(now, row.user_id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.json({ verified: true });
  });

  return router;
}

/** Needs a logged-in user: ask for the email again. Always answers the same, so nothing is revealed. */
export function emailVerificationAuthedRoutes(ctx) {
  const router = Router();
  router.post('/auth/email/verify/request', async (req, res) => {
    const user = ctx.db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    try {
      await sendVerification(ctx, user);
    } catch (error) {
      console.error('Verification email failed:', error.message);
    }
    res.status(202).json({ message: 'Jika email ini belum terverifikasi, tautan verifikasi dikirim.' });
  });
  return router;
}
