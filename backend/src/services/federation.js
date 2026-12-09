import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  sign,
  verify,
} from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { HttpError } from '../utils/errors.js';

/** The shared-account agreement between Teduh, Healthify and TidurKu (see README, "Akun bersama"). */
export const ISSUER = 'teduh';
export const PEERS = ['healthify', 'tidurku'];
export const ASSERTION_SECONDS = 120;
const CLOCK_SKEW_SECONDS = 60;
const JWKS_FRESH_MS = 10 * 60_000;
const JWKS_REFETCH_MIN_MS = 30_000;

const invalid = (message = 'Token jaminan tidak valid.') => new HttpError(401, 'TOKEN_INVALID', message);

const encode = (value) => Buffer.from(value).toString('base64url');
const decodeJson = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

/** Signs `claims` as a compact JWT with an Ed25519 key. Exported so tests can act as another group. */
export function signJwt(privateKey, kid, claims) {
  const input = `${encode(JSON.stringify({ alg: 'EdDSA', typ: 'JWT', kid }))}.${encode(JSON.stringify(claims))}`;
  return `${input}.${encode(sign(null, Buffer.from(input), privateKey))}`;
}

/** Public part of a key as a JWK, with a `kid` taken from its thumbprint. */
export function publicJwk(privateKey) {
  const { kty, crv, x } = createPublicKey(privateKey).export({ format: 'jwk' });
  const kid = createHash('sha256').update(JSON.stringify({ crv, kty, x })).digest('base64url').slice(0, 16);
  return { kty, crv, x, kid, use: 'sig', alg: 'EdDSA' };
}

/** Key from FEDERATION_PRIVATE_KEY, else from a file (created on first start), else a throwaway one. */
function loadPrivateKey(config) {
  if (config.federationPrivateKey) {
    return createPrivateKey(config.federationPrivateKey.replace(/\\n/g, '\n'));
  }
  const path = config.federationKeyPath;
  if (!path) return generateKeyPairSync('ed25519').privateKey;
  if (existsSync(path)) return createPrivateKey(readFileSync(path));
  const { privateKey } = generateKeyPairSync('ed25519');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  return privateKey;
}

function parseJwt(token) {
  const parts = String(token).split('.');
  if (parts.length !== 3) throw invalid();
  try {
    return {
      header: decodeJson(parts[0]),
      payload: decodeJson(parts[1]),
      input: `${parts[0]}.${parts[1]}`,
      signature: Buffer.from(parts[2], 'base64url'),
    };
  } catch {
    throw invalid();
  }
}

/**
 * Issues assertions for the other two groups and checks the ones they issue for us.
 * `fetchImpl` and `now` can be replaced in tests.
 */
export function createFederation(config, { fetchImpl = fetch, now = () => Date.now() } = {}) {
  const privateKey = loadPrivateKey(config);
  const jwk = publicJwk(privateKey);
  const baseUrls = { healthify: config.healthifyUrl, tidurku: config.tidurkuUrl };
  const cache = new Map(); // issuer -> { keys, fetchedAt }

  async function refresh(issuer) {
    const response = await fetchImpl(`${baseUrls[issuer]}/.well-known/jwks.json`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json();
    const keys = (Array.isArray(body?.keys) ? body.keys : []).filter(
      (key) => key?.kty === 'OKP' && key?.crv === 'Ed25519' && typeof key?.kid === 'string' && typeof key?.x === 'string',
    );
    cache.set(issuer, { keys, fetchedAt: now() });
    return keys;
  }

  /** Public key of `issuer` with this `kid`. Cached for 10 minutes; an unknown `kid` triggers one refetch. */
  async function keyFor(issuer, kid) {
    const cached = cache.get(issuer);
    const find = (keys) => keys.find((key) => key.kid === kid);
    const age = cached ? now() - cached.fetchedAt : Infinity;
    if (cached && age < JWKS_FRESH_MS) {
      const hit = find(cached.keys);
      if (hit || age < JWKS_REFETCH_MIN_MS) return hit ?? null;
    }
    try {
      return find(await refresh(issuer)) ?? null;
    } catch {
      const stale = cached && find(cached.keys);
      if (stale) return stale;
      throw new HttpError(503, 'ISSUER_UNAVAILABLE', 'Kunci penerbit token belum bisa diambil. Coba lagi sebentar.');
    }
  }

  return {
    jwks: () => ({ keys: [jwk] }),

    /** The assertion Teduh hands to `audience`: who the user is, valid for two minutes, usable once. */
    issue(user, audience) {
      const iat = Math.floor(now() / 1000);
      return signJwt(privateKey, jwk.kid, {
        iss: ISSUER,
        aud: audience,
        sub: user.id,
        email: user.email,
        email_verified: Boolean(user.email_verified_at),
        ...(user.display_name ? { name: user.display_name } : {}),
        iat,
        exp: iat + ASSERTION_SECONDS,
        jti: randomBytes(16).toString('hex'),
      });
    },

    /** Checks an assertion from Healthify or TidurKu. Returns its claims, or throws 401/503. */
    async verifyAssertion(token) {
      const { header, payload, input, signature } = parseJwt(token);
      if (header?.alg !== 'EdDSA' || typeof header.kid !== 'string') throw invalid();
      if (!PEERS.includes(payload?.iss)) throw invalid();

      const key = await keyFor(payload.iss, header.kid);
      if (!key) throw invalid();
      let signed = false;
      try {
        signed = verify(null, Buffer.from(input), createPublicKey({ key, format: 'jwk' }), signature);
      } catch {
        signed = false;
      }
      if (!signed) throw invalid();

      const nowSeconds = Math.floor(now() / 1000);
      const { aud, sub, email, email_verified: verified, iat, exp, jti, name } = payload;
      const sound =
        aud === ISSUER &&
        typeof sub === 'string' && sub.length > 0 && sub.length <= 128 &&
        typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120 &&
        typeof verified === 'boolean' &&
        Number.isInteger(iat) && Number.isInteger(exp) &&
        exp > nowSeconds - CLOCK_SKEW_SECONDS &&
        iat <= nowSeconds + CLOCK_SKEW_SECONDS &&
        exp - iat <= ASSERTION_SECONDS &&
        typeof jti === 'string' && jti.length >= 16 && jti.length <= 128;
      if (!sound) throw invalid();

      return {
        issuer: payload.iss,
        subject: sub,
        email: email.trim().toLowerCase(),
        emailVerified: verified,
        name: typeof name === 'string' ? name.trim().slice(0, 40) : '',
        jti,
        exp,
      };
    },
  };
}
