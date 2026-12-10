import { createHash, randomBytes } from 'node:crypto';

import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

import { forbidden, unauthorized } from './utils/errors.js';

const BCRYPT_COST = 10;

export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_COST);
export const verifyPassword = (password, hash) => bcrypt.compare(password, hash);

export function signToken(config, user) {
  return jwt.sign({ role: user.role, ver: user.token_version }, config.jwtSecret, {
    subject: user.id,
    expiresIn: config.jwtExpiresIn,
  });
}

/**
 * Requires `Authorization: Bearer <jwt>` and puts `{ id, role }` on `req.user` (FR-01, FR-02).
 * The token of a deleted account is refused, even before it expires (FR-06), and so is one from
 * before the password was last changed or reset.
 */
export function requireAuth(config, db) {
  const find = db.prepare('SELECT token_version FROM users WHERE id = ?');
  return (req, _res, next) => {
    const header = req.get('authorization') ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) return next(unauthorized());
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    } catch {
      return next(unauthorized('Token tidak valid atau sudah kedaluwarsa.'));
    }
    const user = find.get(payload.sub);
    if (!user) return next(unauthorized('Akun ini sudah dihapus.'));
    // A token from before this field existed counts as version 0.
    if ((payload.ver ?? 0) !== user.token_version) {
      return next(unauthorized('Kata sandi sudah diganti. Masuk lagi.'));
    }
    req.user = { id: payload.sub, role: payload.role };
    return next();
  };
}

export function requireAdmin(req, _res, next) {
  if (req.user?.role !== 'admin') {
    return next(forbidden('ADMIN_ONLY', 'Hanya admin yang boleh mengakses ini.'));
  }
  return next();
}

/** API keys are random, shown once, and stored only as a SHA-256 hash (FR-03). */
export function generateApiKey() {
  const key = `tdh_${randomBytes(24).toString('hex')}`;
  return { key, hash: hashApiKey(key), prefix: key.slice(0, 8) };
}

export const hashApiKey = (key) => createHash('sha256').update(key).digest('hex');

/** Requires `X-API-Key` of an active key and puts `{ id, group }` on `req.partner` (FR-04). */
export function requireApiKey(db) {
  const find = db.prepare('SELECT id, group_slug FROM api_keys WHERE key_hash = ? AND revoked_at IS NULL');
  return (req, _res, next) => {
    const key = req.get('x-api-key');
    if (!key) return next(unauthorized('Header X-API-Key diperlukan.'));
    const row = find.get(hashApiKey(key));
    if (!row) return next(unauthorized('API key tidak valid atau sudah dicabut.'));
    req.partner = { id: row.id, group: row.group_slug };
    return next();
  };
}
