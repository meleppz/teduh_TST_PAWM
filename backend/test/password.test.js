import assert from 'node:assert/strict';
import { test } from 'node:test';

import { startServer } from './helpers.js';

const EMAIL = 'sandi@teduh.test';
const OLD = 'Password123';
const NEW = 'SandiBaru456';

const tokenOf = (mail) => /token=([a-f0-9]{64})/.exec(mail.text)[1];
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

async function setup() {
  const server = await startServer();
  const res = await server.call('POST', '/auth/register', { body: { email: EMAIL, password: OLD } });
  assert.equal(res.status, 201);
  server.mails.length = 0;
  const login = (password) => server.call('POST', '/auth/login', { body: { email: EMAIL, password } });
  const forgot = async (email = EMAIL) => {
    const reply = await server.call('POST', '/auth/password/forgot', { body: { email } });
    await settle();
    return reply;
  };
  const reset = (token, newPassword = NEW) =>
    server.call('POST', '/auth/password/reset', { body: { token, newPassword } });
  return { server, token: res.body.token, id: res.body.user.id, login, forgot, reset };
}

test('a reset link sets a new password once and ends older logins', async () => {
  const { server, token, login, forgot, reset } = await setup();
  assert.equal((await forgot()).status, 202);
  assert.equal(server.mails.length, 1);
  const link = tokenOf(server.mails[0]);
  assert.equal(server.db.prepare('SELECT COUNT(*) AS n FROM password_resets WHERE token_hash = ?').get(link).n, 0);

  assert.equal((await reset(link, 'lemah')).status, 400);
  assert.equal((await reset(link)).status, 204);
  assert.equal((await login(OLD)).status, 401);
  const fresh = await login(NEW);
  assert.equal(fresh.status, 200);
  assert.equal(fresh.body.user.emailVerified, true);
  assert.equal((await server.call('GET', '/me', { token })).status, 401);
  assert.equal((await server.call('GET', '/me', { token: fresh.body.token })).status, 200);

  const again = await reset(link, 'SandiLain789');
  assert.equal(again.body.error.code, 'RESET_INVALID');
  server.close();
});

test('an unknown email gets the same answer and no mail; links are limited and expire', async () => {
  const { server, forgot, reset } = await setup();
  const unknown = await forgot('tidakada@teduh.test');
  const known = await forgot();
  assert.deepEqual([unknown.status, unknown.body], [known.status, known.body]);
  assert.equal(server.mails.length, 1);

  for (let i = 0; i < 5; i += 1) await forgot();
  assert.equal(server.mails.length, 3);

  const link = tokenOf(server.mails[0]);
  server.db.prepare('UPDATE password_resets SET expires_at = ?').run(new Date(Date.now() - 1000).toISOString());
  assert.equal((await reset(link)).body.error.code, 'RESET_INVALID');
  server.close();
});

test('a reset of an unverified account removes links made before the email was proven', async () => {
  const { server, id, forgot, reset } = await setup();
  server.db
    .prepare('INSERT INTO federation_links (user_id, issuer, subject, created_at) VALUES (?, ?, ?, ?)')
    .run(id, 'healthify', 'orang-lain', new Date().toISOString());
  await forgot();
  assert.equal((await reset(tokenOf(server.mails[0]))).status, 204);
  assert.equal(server.db.prepare('SELECT COUNT(*) AS n FROM federation_links').get().n, 0);
  server.close();
});

test('changing the password needs the current one and returns a new login', async () => {
  const { server, token, login } = await setup();
  const change = (currentPassword) =>
    server.call('PUT', '/me/password', { token, body: { currentPassword, newPassword: NEW } });

  const wrong = await change('Salah1234');
  assert.equal(wrong.status, 400);
  assert.equal(wrong.body.error.code, 'WRONG_PASSWORD');

  const ok = await change(OLD);
  assert.equal(ok.status, 200);
  assert.equal((await server.call('GET', '/me', { token })).status, 401);
  assert.equal((await server.call('GET', '/me', { token: ok.body.token })).status, 200);
  assert.equal((await login(NEW)).status, 200);
  server.close();
});

test('signing up cannot erase a shared-login account that already holds records', async () => {
  const server = await startServer();
  const insertShared = (id, email) =>
    server.db
      .prepare(
        `INSERT INTO users (id, email, password_hash, role, display_name, created_at, has_password)
         VALUES (?, ?, 'x', 'user', '', ?, 0)`,
      )
      .run(id, email, new Date().toISOString());
  const register = (email) => server.call('POST', '/auth/register', { body: { email, password: OLD } });

  insertShared('with-data', 'isi@teduh.test');
  server.db
    .prepare(
      `INSERT INTO mood_entries (user_id, mood, energy, emotions, contexts, day, created_at, updated_at)
       VALUES ('with-data', 3, 3, '[]', '[]', '2026-12-09', '2026-12-09T00:00:00.000Z', '2026-12-09T00:00:00.000Z')`,
    )
    .run();
  const refused = await register('isi@teduh.test');
  assert.equal(refused.status, 409);
  assert.equal(refused.body.error.code, 'EMAIL_TAKEN');
  assert.equal(server.db.prepare('SELECT COUNT(*) AS n FROM mood_entries').get().n, 1);

  insertShared('empty', 'kosong@teduh.test');
  assert.equal((await register('kosong@teduh.test')).status, 201);
  server.close();
});
