import assert from 'node:assert/strict';
import { test } from 'node:test';

import { startServer } from './helpers.js';

const tokenOf = (mail) => /token=([a-f0-9]{64})/.exec(mail.text)[1];

async function register(server, email = 'verif@teduh.test') {
  const res = await server.call('POST', '/auth/register', { body: { email, password: 'Password123' } });
  assert.equal(res.status, 201);
  return res.body;
}

test('registering sends a link, and opening it once verifies the email', async () => {
  const server = await startServer();
  const { token, user } = await register(server);
  assert.equal(user.emailVerified, false);
  assert.equal(server.mails.length, 1);
  assert.equal(server.mails[0].to, 'verif@teduh.test');

  const link = tokenOf(server.mails[0]);
  const ok = await server.call('POST', '/auth/email/verify', { body: { token: link } });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body, { verified: true });
  assert.equal((await server.call('GET', '/me', { token })).body.emailVerified, true);

  const again = await server.call('POST', '/auth/email/verify', { body: { token: link } });
  assert.equal(again.status, 400);
  assert.equal(again.body.error.code, 'VERIFICATION_INVALID');
  server.close();
});

test('wrong, expired, and old-email tokens are refused; the token itself is never stored', async () => {
  const server = await startServer();
  await register(server);
  const link = tokenOf(server.mails[0]);

  const wrong = await server.call('POST', '/auth/email/verify', { body: { token: 'a'.repeat(64) } });
  assert.equal(wrong.body.error.code, 'VERIFICATION_INVALID');
  const malformed = await server.call('POST', '/auth/email/verify', { body: { token: 'x' } });
  assert.equal(malformed.body.error.code, 'VERIFICATION_INVALID');

  assert.equal(server.db.prepare('SELECT COUNT(*) AS n FROM email_verifications WHERE token_hash = ?').get(link).n, 0);

  server.db.prepare('UPDATE email_verifications SET expires_at = ?').run(new Date(Date.now() - 1000).toISOString());
  assert.equal((await server.call('POST', '/auth/email/verify', { body: { token: link } })).status, 400);

  server.db.prepare('UPDATE email_verifications SET expires_at = ?').run(new Date(Date.now() + 60_000).toISOString());
  server.db.prepare("UPDATE users SET email = 'other@teduh.test' WHERE email = 'verif@teduh.test'").run();
  assert.equal((await server.call('POST', '/auth/email/verify', { body: { token: link } })).status, 400);
  server.close();
});

test('the emailed link opens a page, and only the POST spends the token', async () => {
  const server = await startServer();
  await register(server);
  const link = tokenOf(server.mails[0]);

  const page = await fetch(`${server.base}/auth/email/verify?token=${link}`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /html/);
  assert.match(await page.text(), /Verifikasi emailku/);
  // Opening the page (what a mail scanner does) did not use the token up.
  assert.equal((await server.call('POST', '/auth/email/verify', { body: { token: link } })).status, 200);

  const odd = await fetch(`${server.base}/auth/email/verify?token=%3Cscript%3E`);
  assert.doesNotMatch(await odd.text(), /<script>alert|%3Cscript/);
  server.close();
});

test('asking again sends a new link, at most 3 per hour, and always answers the same', async () => {
  const server = await startServer();
  const { token } = await register(server); // mail 1
  const bodies = [];
  for (let i = 0; i < 4; i += 1) {
    const res = await server.call('POST', '/auth/email/verify/request', { token });
    assert.equal(res.status, 202);
    bodies.push(res.body);
  }
  assert.equal(server.mails.length, 3); // the 4th ask sent nothing
  assert.equal(new Set(bodies.map((b) => JSON.stringify(b))).size, 1);
  assert.equal((await server.call('POST', '/auth/email/verify/request', {})).status, 401);
  server.close();
});

test('an already verified user is not mailed again', async () => {
  const server = await startServer();
  const { token } = await register(server);
  await server.call('POST', '/auth/email/verify', { body: { token: tokenOf(server.mails[0]) } });
  const before = server.mails.length;
  assert.equal((await server.call('POST', '/auth/email/verify/request', { token })).status, 202);
  assert.equal(server.mails.length, before);
  server.close();
});
