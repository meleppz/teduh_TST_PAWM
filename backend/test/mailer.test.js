import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createMailer } from '../src/services/mailer.js';

const message = { to: 'orang@contoh.id', subject: 'Verifikasi', text: 'tautan' };

test('with a Gmail app password the email goes through Gmail, sent as that account', async () => {
  const sent = [];
  let options;
  const mailer = createMailer(
    { gmailUser: 'teduh.uji@gmail.com', gmailAppPassword: 'abcdefghijklmnop', resendApiKey: 're_x', isProduction: true },
    {
      createTransport: (given) => {
        options = given;
        return { sendMail: async (mail) => sent.push(mail) };
      },
    },
  );
  await mailer.send(message);
  assert.equal(options.host, 'smtp.gmail.com');
  assert.equal(options.secure, true);
  assert.deepEqual(sent, [{ from: { name: 'Teduh', address: 'teduh.uji@gmail.com' }, ...message }]);
});

test('with no mail account in production nothing is sent and the link is not logged', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const log = t.mock.method(console, 'log', () => {});
  const mailer = createMailer({ gmailUser: '', gmailAppPassword: '', resendApiKey: '', isProduction: true }, {
    createTransport: () => assert.fail('no Gmail account is set'),
  });
  await mailer.send(message);
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(log.mock.callCount(), 0);
});
