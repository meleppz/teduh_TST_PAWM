import { randomBytes, randomUUID } from 'node:crypto';

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';

import { hashPassword, signToken, verifyPassword } from '../auth.js';
import { transaction } from '../db.js';
import { ASSERTION_SECONDS, PEERS } from '../services/federation.js';
import { conflict, forbidden, HttpError, parse, unauthorized } from '../utils/errors.js';
import { passwordSchema, publicUser } from './auth.js';

const JTI_KEEP_SECONDS = 300;

/** The shared-account contract uses INVALID_REQUEST for a malformed body. */
function body(schema, data) {
  try {
    return parse(schema, data);
  } catch (error) {
    if (error.status === 400) error.code = 'INVALID_REQUEST';
    throw error;
  }
}

/** "7d" / "12h" / "30m" / "60s" / "3600" as seconds. */
function seconds(value) {
  const match = /^(\d+)([smhd])?$/.exec(String(value));
  if (!match) return 7 * 86_400;
  return Number(match[1]) * ({ s: 1, m: 60, h: 3600, d: 86_400 }[match[2] ?? 's']);
}

const audienceSchema = z.object({ audience: z.enum(PEERS) });
const exchangeSchema = z.object({ token: z.string().min(1).max(4096), password: z.string().min(1).max(72).optional() });
const unlinkSchema = z.object({ issuer: z.enum(PEERS).optional() });

/** Calls allowed per key in the last minute, kept in memory (one process, so that is enough). */
function windowLimiter(limit) {
  const hits = new Map();
  return (key) => {
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((time) => now - time < 60_000);
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) for (const [k, v] of hits) if (v.every((time) => now - time >= 60_000)) hits.delete(k);
    return recent.length <= limit;
  };
}

const tooMany = () => new HttpError(429, 'RATE_LIMITED', 'Terlalu sering mencoba. Coba lagi sebentar.');

/** Public part: the public key and the exchange of an assertion from another group for a Teduh login. */
export function federationPublicRoutes({ db, config, federation }) {
  const router = Router();
  const bySubject = windowLimiter(config.federationPerMinute);

  router.get('/.well-known/jwks.json', (_req, res) => {
    res.set('Cache-Control', 'public, max-age=300').json(federation.jwks());
  });

  const perIp = rateLimit({
    windowMs: 60_000,
    limit: config.federationPerMinute,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    validate: false,
    handler: (_req, _res, next) => next(tooMany()),
  });

  const findLink = db.prepare('SELECT user_id FROM federation_links WHERE issuer = ? AND subject = ?');
  const findUserByEmail = db.prepare('SELECT * FROM users WHERE email = ?');
  const findUser = db.prepare('SELECT * FROM users WHERE id = ?');
  const linkOf = db.prepare('SELECT subject FROM federation_links WHERE user_id = ? AND issuer = ?');
  const addLink = db.prepare('INSERT INTO federation_links (user_id, issuer, subject, created_at) VALUES (?, ?, ?, ?)');

  router.post('/auth/federated', perIp, async (req, res) => {
    const input = body(exchangeSchema, req.body);
    const claims = await federation.verifyAssertion(input.token);
    if (!bySubject(`${claims.issuer}:${claims.subject}`)) throw tooMany();

    // An assertion works once. It is refused if already spent, and spent only when it actually logs someone in
    // or links an account: a 409 asking for the password does not use it up, so the caller may resend the same
    // token together with the password (as Healthify's documentation says).
    const nowSeconds = Math.floor(Date.now() / 1000);
    db.prepare('DELETE FROM federation_jti WHERE expires_at < ?').run(nowSeconds);
    const key = `${claims.issuer}:${claims.jti}`;
    const replayed = () => new HttpError(401, 'TOKEN_REPLAYED', 'Token jaminan ini sudah pernah dipakai.');
    if (db.prepare('SELECT 1 FROM federation_jti WHERE jti = ?').get(key)) throw replayed();
    const spend = () => {
      const done = db
        .prepare('INSERT OR IGNORE INTO federation_jti (jti, expires_at) VALUES (?, ?)')
        .run(key, Math.max(claims.exp, nowSeconds) + JTI_KEEP_SECONDS);
      if (done.changes === 0) throw replayed(); // someone used it while we were checking the password
    };

    let created = false;
    let user;
    const link = findLink.get(claims.issuer, claims.subject);
    if (link) {
      spend();
      user = findUser.get(link.user_id);
    } else {
      // Hashed before looking at the database: no `await` between the check and the insert below.
      const unusableHash = await hashPassword(randomBytes(24).toString('hex'));
      const local = findUserByEmail.get(claims.email);
      if (!local) {
        // Nobody here has this email: a new account, with no password and an unverified email.
        const id = randomUUID();
        spend();
        transaction(db, () => {
          db.prepare(
            `INSERT INTO users (id, email, password_hash, role, display_name, created_at, has_password)
             VALUES (?, ?, ?, 'user', ?, ?, 0)`,
          ).run(id, claims.email, unusableHash, claims.name, new Date().toISOString());
          addLink.run(id, claims.issuer, claims.subject, new Date().toISOString());
        });
        user = findUser.get(id);
        created = true;
      } else {
        const alreadyLinked = linkOf.get(local.id, claims.issuer);
        if (alreadyLinked) {
          throw conflict('LINK_CONFLICT', 'Akun ini sudah tertaut ke pengguna lain dari aplikasi tersebut.');
        }
        const bothVerified = claims.emailVerified && Boolean(local.email_verified_at);
        if (!bothVerified) {
          // One password check, once; after that the link exists and no password is asked again.
          if (local.has_password === 0) {
            throw conflict('LINK_REQUIRES_PASSWORD', 'Akun ini belum bisa disambungkan otomatis.', { reason: 'no_password' });
          }
          if (input.password === undefined) {
            throw conflict('LINK_REQUIRES_PASSWORD', 'Masukkan kata sandi akun Teduh untuk menyambungkannya.');
          }
          if (!(await verifyPassword(input.password, local.password_hash))) {
            throw unauthorized('Kata sandi salah.');
          }
        }
        spend();
        addLink.run(local.id, claims.issuer, claims.subject, new Date().toISOString());
        user = local;
      }
    }

    res.json({
      accessToken: signToken(config, user),
      expiresIn: seconds(config.jwtExpiresIn),
      user: publicUser(user),
      created,
      linked: true,
    });
  });

  return router;
}

/** Needs a logged-in user: choose who to link to, hand out an assertion, and undo the link. */
export function federationAuthedRoutes({ db, federation }) {
  const router = Router();
  const hasConsent = db.prepare('SELECT 1 FROM federation_audiences WHERE user_id = ? AND audience = ?');

  router.get('/me/federation', (req, res) => {
    const linked = new Set(
      db.prepare('SELECT audience FROM federation_audiences WHERE user_id = ?').all(req.user.id).map((r) => r.audience),
    );
    const links = new Set(
      db.prepare('SELECT issuer FROM federation_links WHERE user_id = ?').all(req.user.id).map((r) => r.issuer),
    );
    res.json({
      apps: PEERS.map((app) => ({ app, enabled: linked.has(app), connectedHere: links.has(app) })),
    });
  });

  router.put('/me/federation/:app', (req, res) => {
    const { audience } = body(audienceSchema, { audience: req.params.app });
    db.prepare(
      'INSERT INTO federation_audiences (user_id, audience, granted_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
    ).run(req.user.id, audience, new Date().toISOString());
    res.json({ app: audience, enabled: true });
  });

  router.delete('/me/federation/:app', (req, res) => {
    const { audience } = body(audienceSchema, { audience: req.params.app });
    db.prepare('DELETE FROM federation_audiences WHERE user_id = ? AND audience = ?').run(req.user.id, audience);
    res.json({ app: audience, enabled: false });
  });

  router.post('/auth/federation-token', (req, res) => {
    const { audience } = body(audienceSchema, req.body);
    if (!hasConsent.get(req.user.id, audience)) {
      throw forbidden('NOT_LINKED', 'Aplikasi tujuan belum kamu tautkan. Aktifkan dulu di pengaturan.');
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ token: federation.issue(user, audience), expiresIn: ASSERTION_SECONDS });
  });

  router.delete('/auth/federation/link', (req, res) => {
    const { issuer } = body(unlinkSchema, req.body ?? {});
    if (issuer) {
      db.prepare('DELETE FROM federation_links WHERE user_id = ? AND issuer = ?').run(req.user.id, issuer);
    } else {
      db.prepare('DELETE FROM federation_links WHERE user_id = ?').run(req.user.id);
    }
    res.status(204).end();
  });

  // An account born through the shared login has no password; this sets the first one.
  router.post('/me/password', async (req, res) => {
    const input = body(z.object({ newPassword: passwordSchema }), req.body);
    const user = db.prepare('SELECT has_password FROM users WHERE id = ?').get(req.user.id);
    if (user.has_password !== 0) throw conflict('PASSWORD_ALREADY_SET', 'Akun ini sudah punya kata sandi.');
    db.prepare('UPDATE users SET password_hash = ?, has_password = 1 WHERE id = ?').run(
      await hashPassword(input.newPassword),
      req.user.id,
    );
    res.status(204).end();
  });

  return router;
}
