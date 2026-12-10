import { createHash, randomBytes } from 'node:crypto';

import { Router } from 'express';
import { z } from 'zod';

import { hashPassword, signToken, verifyPassword } from '../auth.js';
import { transaction } from '../db.js';
import { HttpError, parse } from '../utils/errors.js';
import { passwordSchema, publicUser } from './auth.js';

const TOKEN_MINUTES = 60;
const MAX_PER_HOUR = 3;
const TOKEN = /^[a-f0-9]{64}$/;
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

const invalidLink = () =>
  new HttpError(400, 'RESET_INVALID', 'Tautan tidak valid, sudah dipakai, atau sudah kedaluwarsa.');

const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email().max(120) });
const resetSchema = z.object({ token: z.string().regex(TOKEN), newPassword: passwordSchema });
const changeSchema = z.object({ currentPassword: z.string().min(1).max(72), newPassword: passwordSchema });

/** Mails a one-time link, at most 3 per hour per account. Nothing happens for an unknown email. */
async function sendReset({ db, config, mailer }, email) {
  const user = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email);
  if (!user) return;
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const recent = db
    .prepare('SELECT COUNT(*) AS n FROM password_resets WHERE user_id = ? AND created_at > ?')
    .get(user.id, since).n;
  if (recent >= MAX_PER_HOUR) return;

  const token = randomBytes(32).toString('hex');
  const now = new Date();
  db.prepare('INSERT INTO password_resets (user_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    user.id,
    sha256(token),
    now.toISOString(),
    new Date(now.getTime() + TOKEN_MINUTES * 60_000).toISOString(),
  );

  await mailer.send({
    to: user.email,
    subject: 'Atur ulang kata sandi Teduh',
    text:
      'Halo! Buka tautan ini untuk membuat kata sandi baru:\n\n' +
      `${config.publicUrl}/api/auth/password/reset?token=${token}\n\n` +
      `Tautan berlaku ${TOKEN_MINUTES} menit dan hanya bisa dipakai sekali. Kalau bukan kamu yang meminta, ` +
      'abaikan saja: kata sandimu tidak berubah.',
  });
}

const PAGE = (token) => `<!doctype html><html lang="id"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Kata sandi baru Teduh</title>
<style>body{font-family:system-ui,sans-serif;background:#F1FAFA;color:#0F4C55;display:grid;place-items:center;min-height:100vh;margin:0}
main{background:#fff;border-radius:24px;padding:32px;width:calc(100% - 48px);max-width:360px;box-sizing:border-box;text-align:center;box-shadow:0 8px 24px rgba(15,76,85,.1)}
input{width:100%;box-sizing:border-box;margin:6px 0;padding:12px;font-size:16px;border:1px solid #BFE0E4;border-radius:12px}
button{background:#0F7A88;color:#fff;border:0;border-radius:999px;padding:12px 24px;font-size:16px;cursor:pointer;margin-top:8px}</style>
<main><h1>Kata sandi baru</h1><p id="msg">Minimal 8 karakter, ada huruf dan angka.</p>
<form id="form">
<input id="one" type="password" autocomplete="new-password" placeholder="Kata sandi baru" required maxlength="72">
<input id="two" type="password" autocomplete="new-password" placeholder="Ulangi kata sandi" required maxlength="72">
<button id="go">Simpan</button></form></main>
<script>
document.getElementById('form').onsubmit = async (event) => {
  event.preventDefault();
  const msg = document.getElementById('msg'), btn = document.getElementById('go');
  const one = document.getElementById('one').value;
  if (one !== document.getElementById('two').value) { msg.textContent = 'Kedua isian belum sama.'; return; }
  btn.disabled = true;
  try {
    const res = await fetch('/api/auth/password/reset', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: ${JSON.stringify(token)}, newPassword: one }) });
    if (res.ok) { msg.textContent = 'Kata sandi tersimpan. Masuk lagi di aplikasi Teduh.'; document.getElementById('form').remove(); return; }
    const code = (await res.json()).error?.code;
    msg.textContent = code === 'VALIDATION_ERROR' ? 'Minimal 8 karakter, ada huruf dan angka.' : 'Tautan tidak valid, sudah dipakai, atau sudah kedaluwarsa.';
  } catch { msg.textContent = 'Tidak bisa terhubung. Coba lagi.'; }
  btn.disabled = false;
};
</script></html>`;

/** Public part: asking for the link, the page behind it, and the call that consumes the token. */
export function passwordResetRoutes(ctx) {
  const { db } = ctx;
  const router = Router();

  // Always the same answer, sent before the email, so neither the reply nor its timing says
  // whether the email has an account here.
  router.post('/auth/password/forgot', (req, res) => {
    const { email } = parse(forgotSchema, req.body);
    sendReset(ctx, email).catch((error) => console.error('Reset email failed:', error.message));
    res.status(202).json({ message: 'Jika email ini terdaftar, tautan untuk membuat kata sandi baru dikirim.' });
  });

  router.get('/auth/password/reset', (req, res) => {
    const token = String(req.query.token ?? '');
    res.type('html').send(PAGE(TOKEN.test(token) ? token : ''));
  });

  router.post('/auth/password/reset', async (req, res) => {
    const body = parse(resetSchema, req.body);
    // Hashed first: with no `await` between the check and the update, a link cannot be used twice.
    const passwordHash = await hashPassword(body.newPassword);
    const now = new Date().toISOString();
    const row = db
      .prepare(
        `SELECT r.user_id, r.expires_at, r.used_at, u.email_verified_at
         FROM password_resets r JOIN users u ON u.id = r.user_id WHERE r.token_hash = ?`,
      )
      .get(sha256(body.token));
    if (!row || row.used_at || row.expires_at <= now) throw invalidLink();

    transaction(db, () => {
      db.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(now, row.user_id);
      // Opening the link proves the email is theirs.
      db.prepare(
        `UPDATE users SET password_hash = ?, has_password = 1, token_version = token_version + 1,
           email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?`,
      ).run(passwordHash, now, row.user_id);
      // Until now nobody had proven this email, so the account may have been made by someone else:
      // their ways in through another app go too.
      if (!row.email_verified_at) {
        db.prepare('DELETE FROM federation_links WHERE user_id = ?').run(row.user_id);
        db.prepare('DELETE FROM federation_audiences WHERE user_id = ?').run(row.user_id);
      }
    });
    res.status(204).end();
  });

  return router;
}

/** Needs a logged-in user: change the password. Other phones are signed out, this one gets a new token. */
export function passwordChangeRoutes({ db, config }) {
  const router = Router();

  router.put('/me/password', async (req, res) => {
    const body = parse(changeSchema, req.body);
    const before = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
    // Not a 401: the login itself is fine, only the typed password is not.
    if (!(await verifyPassword(body.currentPassword, before.password_hash))) {
      throw new HttpError(400, 'WRONG_PASSWORD', 'Kata sandi saat ini salah.');
    }
    db.prepare(
      'UPDATE users SET password_hash = ?, has_password = 1, token_version = token_version + 1 WHERE id = ?',
    ).run(await hashPassword(body.newPassword), req.user.id);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ token: signToken(config, user), user: publicUser(user) });
  });

  return router;
}
