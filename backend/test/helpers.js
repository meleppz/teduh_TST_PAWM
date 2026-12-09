import assert from 'node:assert/strict';

import { createApp } from '../src/app.js';
import { ensureAdmin } from '../src/bootstrap.js';
import { config as baseConfig } from '../src/config.js';
import { openDb } from '../src/db.js';

/** Starts the real app on a random port with an empty in-memory database. */
export async function startServer(overrides = {}, { assistant, federation } = {}) {
  const config = {
    ...baseConfig,
    jwtSecret: 'test-secret',
    adminEmail: 'admin@teduh.test',
    adminPassword: 'AdminPass123',
    ipRateLimitPerMinute: 1000,
    // Tests never call the real Gemini API.
    geminiApiKey: '',
    // Nor the real Healthify.
    healthifyApiKey: '',
    // Nor the real TidurKu.
    tidurkuApiKey: '',
    ...overrides,
  };
  const db = openDb(':memory:');
  await ensureAdmin(db, config);
  // Emails are collected here instead of being sent or printed.
  const mails = [];
  const mailer = { send: async (mail) => void mails.push(mail) };
  const server = createApp({
    db,
    config,
    mailer,
    ...(assistant ? { assistant } : {}),
    ...(federation ? { federation } : {}),
  }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api`;

  async function call(method, path, { token, key, body } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(key ? { 'x-api-key': key } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  }

  let counter = 0;
  /** Registers a fresh user and returns { token, id }. */
  async function newUser() {
    counter += 1;
    const res = await call('POST', '/auth/register', {
      body: { email: `user${counter}-${Math.random().toString(36).slice(2)}@teduh.test`, password: 'Password123' },
    });
    assert.equal(res.status, 201);
    return { token: res.body.token, id: res.body.user.id };
  }

  async function adminToken() {
    const res = await call('POST', '/auth/login', { body: { email: config.adminEmail, password: config.adminPassword } });
    return res.body.token;
  }

  return { call, base, db, mails, newUser, adminToken, close: () => server.close() };
}
