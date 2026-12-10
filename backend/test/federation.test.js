import assert from 'node:assert/strict';
import { createPublicKey, generateKeyPairSync, randomBytes, verify } from 'node:crypto';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';

import { publicJwk, signJwt } from '../src/services/federation.js';
import { startServer } from './helpers.js';

/** Stand-ins for Healthify and TidurKu: each serves its own public key at /.well-known/jwks.json. */
const peers = {
  healthify: generateKeyPairSync('ed25519').privateKey,
  tidurku: generateKeyPairSync('ed25519').privateKey,
};
const stranger = generateKeyPairSync('ed25519').privateKey;
let fake;
let url;

before(async () => {
  fake = createServer((req, res) => {
    const peer = req.url.split('/')[1];
    if (!peers[peer] || !req.url.endsWith('/.well-known/jwks.json')) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ keys: [publicJwk(peers[peer])] }));
  }).listen(0);
  await new Promise((resolve) => fake.once('listening', resolve));
  url = `http://127.0.0.1:${fake.address().port}`;
});

after(() => fake.close());

const start = (overrides) =>
  startServer({ healthifyUrl: `${url}/healthify`, tidurkuUrl: `${url}/tidurku`, ...overrides });

/** An assertion as a peer would issue it for Teduh. */
function assertion({ iss = 'healthify', key = peers[iss], kid, ...changes } = {}) {
  const iat = Math.floor(Date.now() / 1000);
  return signJwt(key, kid ?? publicJwk(peers[iss] ?? key).kid, {
    iss,
    aud: 'teduh',
    sub: 'h-1',
    email: 'shared@teduh.test',
    email_verified: false,
    iat,
    exp: iat + 120,
    jti: randomBytes(16).toString('hex'),
    ...changes,
  });
}

const exchange = (server, token, extra = {}) => server.call('POST', '/auth/federated', { body: { token, ...extra } });
const code = (res) => res.body?.error?.code;

test('publishes only its public key', async () => {
  const server = await start();
  const res = await server.call('GET', '/.well-known/jwks.json');
  assert.equal(res.status, 200);
  assert.equal(res.body.keys.length, 1);
  const [key] = res.body.keys;
  assert.deepEqual([key.kty, key.crv, key.alg, key.use], ['OKP', 'Ed25519', 'EdDSA', 'sig']);
  assert.ok(key.kid && key.x);
  assert.equal(key.d, undefined);
  server.close();
});

test('hands out an assertion only after the user linked that app, and it verifies against the published key', async () => {
  const server = await start();
  const { token, id } = await server.newUser();

  const before = await server.call('POST', '/auth/federation-token', { token, body: { audience: 'healthify' } });
  assert.equal(before.status, 403);
  assert.equal(code(before), 'NOT_LINKED');
  assert.equal((await server.call('POST', '/auth/federation-token', { token, body: { audience: 'teduh' } })).status, 400);
  assert.equal((await server.call('POST', '/auth/federation-token', { body: { audience: 'healthify' } })).status, 401);

  assert.equal((await server.call('PUT', '/me/federation/healthify', { token })).body.enabled, true);
  const listed = await server.call('GET', '/me/federation', { token });
  assert.deepEqual(
    listed.body.apps.map((a) => [a.app, a.enabled]),
    [['healthify', true], ['tidurku', false]],
  );

  const res = await server.call('POST', '/auth/federation-token', { token, body: { audience: 'healthify' } });
  assert.equal(res.status, 200);
  assert.equal(res.body.expiresIn, 120);

  const [h, p, s] = res.body.token.split('.');
  const header = JSON.parse(Buffer.from(h, 'base64url'));
  const claims = JSON.parse(Buffer.from(p, 'base64url'));
  const jwk = (await server.call('GET', '/.well-known/jwks.json')).body.keys[0];
  assert.equal(header.alg, 'EdDSA');
  assert.equal(header.kid, jwk.kid);
  assert.ok(verify(null, Buffer.from(`${h}.${p}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(s, 'base64url')));
  assert.equal(claims.iss, 'teduh');
  assert.equal(claims.aud, 'healthify');
  assert.equal(claims.sub, id);
  assert.equal(claims.email_verified, false);
  assert.equal(claims.exp - claims.iat, 120);
  assert.equal(claims.jti.length, 32);
  assert.equal(Object.keys(claims).sort().join(), 'aud,email,email_verified,exp,iat,iss,jti,sub');

  await server.call('DELETE', '/me/federation/healthify', { token });
  assert.equal((await server.call('POST', '/auth/federation-token', { token, body: { audience: 'healthify' } })).status, 403);
  server.close();
});

test('a new person gets an account without a password, and the same person keeps it', async () => {
  const server = await start();
  const first = await exchange(server, assertion());
  assert.equal(first.status, 200);
  assert.equal(first.body.created, true);
  assert.equal(first.body.linked, true);
  assert.equal(first.body.user.emailVerified, false);
  assert.equal(first.body.user.hasPassword, false);
  assert.equal(first.body.expiresIn, 604800);
  assert.equal((await server.call('GET', '/me', { token: first.body.accessToken })).status, 200);

  // No password exists, so no password logs in.
  const login = await server.call('POST', '/auth/login', { body: { email: 'shared@teduh.test', password: 'Password123' } });
  assert.equal(login.status, 401);

  const second = await exchange(server, assertion());
  assert.equal(second.body.created, false);
  assert.equal(second.body.user.id, first.body.user.id);

  // The person can choose a password later, once.
  const set = await server.call('POST', '/me/password', { token: first.body.accessToken, body: { newPassword: 'Newpass123' } });
  assert.equal(set.status, 204);
  assert.equal(
    (await server.call('POST', '/auth/login', { body: { email: 'shared@teduh.test', password: 'Newpass123' } })).status,
    200,
  );
  const twice = await server.call('POST', '/me/password', { token: first.body.accessToken, body: { newPassword: 'Another123' } });
  assert.equal(code(twice), 'PASSWORD_ALREADY_SET');
  server.close();
});

test('an assertion works once', async () => {
  const server = await start();
  const token = assertion();
  assert.equal((await exchange(server, token)).status, 200);
  const replay = await exchange(server, token);
  assert.equal(replay.status, 401);
  assert.equal(code(replay), 'TOKEN_REPLAYED');
  server.close();
});

test('refuses tokens that are forged, expired, misdirected or malformed', async () => {
  const server = await start({ federationPerMinute: 1000 });
  const now = Math.floor(Date.now() / 1000);
  const bad = {
    'signed by a stranger': assertion({ key: stranger, kid: publicJwk(peers.healthify).kid }),
    'unknown kid': assertion({ kid: 'nope' }),
    'wrong audience': assertion({ aud: 'tidurku' }),
    'expired': assertion({ iat: now - 400, exp: now - 280 }),
    'too long a life': assertion({ iat: now, exp: now + 3600 }),
    'issued in the future': assertion({ iat: now + 600, exp: now + 700 }),
    'our own issuer': assertion({ iss: 'teduh', key: stranger }),
    'unknown issuer': assertion({ iss: 'someone', key: stranger }),
    'no verified flag': assertion({ email_verified: 'yes' }),
    'bad email': assertion({ email: 'not-an-email' }),
    'short jti': assertion({ jti: 'abc' }),
    'not a jwt': 'a.b.c',
    'garbage': 'x'.repeat(40),
  };
  for (const [name, token] of Object.entries(bad)) {
    const res = await exchange(server, token);
    assert.equal(res.status, 401, name);
    assert.equal(code(res), 'TOKEN_INVALID', name);
  }

  // alg "none" and a swapped algorithm.
  const [, payload] = assertion().split('.');
  const none = `${Buffer.from(JSON.stringify({ alg: 'none', kid: 'x' })).toString('base64url')}.${payload}.`;
  assert.equal(code(await exchange(server, none)), 'TOKEN_INVALID');
  const hs = `${Buffer.from(JSON.stringify({ alg: 'HS256', kid: 'x' })).toString('base64url')}.${payload}.AAAA`;
  assert.equal(code(await exchange(server, hs)), 'TOKEN_INVALID');

  assert.equal((await exchange(server, 5)).status, 400);
  assert.equal(code(await exchange(server, 5)), 'INVALID_REQUEST');
  assert.equal(server.db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1); // only the admin
  server.close();
});

test('an existing account is joined automatically only when both sides verified the email', async () => {
  const server = await start();
  const { id } = await server.newUser();
  const email = server.db.prepare('SELECT email FROM users WHERE id = ?').get(id).email;
  server.db.prepare('UPDATE users SET email_verified_at = ? WHERE id = ?').run(new Date().toISOString(), id);

  const res = await exchange(server, assertion({ email, email_verified: true }));
  assert.equal(res.status, 200);
  assert.equal(res.body.created, false);
  assert.equal(res.body.user.id, id);
  server.close();
});

test('otherwise the password of the existing account is asked for once', async () => {
  const server = await start();
  const { id } = await server.newUser();
  const email = server.db.prepare('SELECT email FROM users WHERE id = ?').get(id).email;
  const as = (changes) => assertion({ email, email_verified: true, ...changes });

  // Local email not verified: the other side's word is not enough.
  const asked = await exchange(server, as());
  assert.equal(asked.status, 409);
  assert.equal(code(asked), 'LINK_REQUIRES_PASSWORD');
  assert.equal(server.db.prepare('SELECT COUNT(*) AS n FROM federation_links').get().n, 0);

  const wrong = await exchange(server, as(), { password: 'Wrongpass999' });
  assert.equal(wrong.status, 401);

  const right = await exchange(server, as(), { password: 'Password123' });
  assert.equal(right.status, 200);
  assert.equal(right.body.user.id, id);

  // From now on no password is needed.
  assert.equal((await exchange(server, as())).status, 200);
  server.close();
});

test('asking for the password does not spend the token: the same one can be resent with the password', async () => {
  const server = await start();
  const { id } = await server.newUser();
  const email = server.db.prepare('SELECT email FROM users WHERE id = ?').get(id).email;
  const token = assertion({ email, email_verified: true });

  assert.equal(code(await exchange(server, token)), 'LINK_REQUIRES_PASSWORD');
  const wrong = await exchange(server, token, { password: 'Wrongpass999' });
  assert.equal(wrong.status, 401); // wrong password, and the token is still not spent
  assert.equal(code(wrong), 'UNAUTHORIZED');
  const ok = await exchange(server, token, { password: 'Password123' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.id, id);
  assert.equal(code(await exchange(server, token, { password: 'Password123' })), 'TOKEN_REPLAYED');
  server.close();
});

test('one account cannot be tied to two different people of the same app', async () => {
  const server = await start();
  const { id } = await server.newUser();
  const email = server.db.prepare('SELECT email FROM users WHERE id = ?').get(id).email;
  server.db.prepare('UPDATE users SET email_verified_at = ? WHERE id = ?').run(new Date().toISOString(), id);

  assert.equal((await exchange(server, assertion({ email, email_verified: true, sub: 'person-a' }))).status, 200);
  const other = await exchange(server, assertion({ email, email_verified: true, sub: 'person-b' }));
  assert.equal(other.status, 409);
  assert.equal(code(other), 'LINK_CONFLICT');

  // A different app may link to the same account.
  assert.equal((await exchange(server, assertion({ iss: 'tidurku', email, email_verified: true, sub: 't-9' }))).status, 200);
  server.close();
});

test('an account made only by the shared login is replaced by a real sign-up with that email', async () => {
  const server = await start();
  const made = await exchange(server, assertion());
  const old = made.body.user.id;
  server.db.prepare('INSERT INTO mood_entries (user_id, mood, day, created_at, updated_at) VALUES (?, 3, ?, ?, ?)').run(
    old,
    '2026-12-01',
    new Date().toISOString(),
    new Date().toISOString(),
  );

  const signup = await server.call('POST', '/auth/register', { body: { email: 'shared@teduh.test', password: 'Password123' } });
  assert.equal(signup.status, 201);
  assert.notEqual(signup.body.user.id, old);
  assert.equal(server.db.prepare('SELECT COUNT(*) AS n FROM mood_entries WHERE user_id = ?').get(old).n, 0);
  assert.equal(server.db.prepare('SELECT COUNT(*) AS n FROM federation_links').get().n, 0);

  // But an account somebody really owns cannot be taken that way.
  const again = await server.call('POST', '/auth/register', { body: { email: 'shared@teduh.test', password: 'Password123' } });
  assert.equal(again.status, 409);
  server.close();
});

test('the user can cut the link, for one app or all', async () => {
  const server = await start();
  const made = await exchange(server, assertion());
  await exchange(server, assertion({ iss: 'tidurku', sub: 't-1' })).then((r) => assert.equal(r.status, 409)); // unverified, no password
  const { accessToken } = made.body;
  assert.equal((await server.call('DELETE', '/auth/federation/link', { token: accessToken, body: { issuer: 'tidurku' } })).status, 204);
  assert.equal(server.db.prepare('SELECT COUNT(*) AS n FROM federation_links').get().n, 1);
  assert.equal((await server.call('DELETE', '/auth/federation/link', { token: accessToken })).status, 204);
  assert.equal(server.db.prepare('SELECT COUNT(*) AS n FROM federation_links').get().n, 0);
  assert.equal((await server.call('DELETE', '/auth/federation/link', { token: accessToken, body: { issuer: 'x' } })).status, 400);
  server.close();
});

test('says so when the issuer\'s key cannot be fetched, and slows down repeated tries', async () => {
  const down = await start({ healthifyUrl: 'http://127.0.0.1:1/healthify' });
  const res = await exchange(down, assertion());
  assert.equal(res.status, 503);
  assert.equal(code(res), 'ISSUER_UNAVAILABLE');
  down.close();

  const limited = await start({ federationPerMinute: 2 });
  assert.equal((await exchange(limited, assertion())).status, 200);
  assert.equal((await exchange(limited, assertion())).status, 200);
  const third = await exchange(limited, assertion());
  assert.equal(third.status, 429);
  assert.equal(code(third), 'RATE_LIMITED');
  limited.close();
});
