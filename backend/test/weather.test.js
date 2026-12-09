import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';

import { startServer } from './helpers.js';

/** A stand-in for Healthify's GET /public/risk. Tests never call the real one. */
let healthify;
let url;
let reply = { status: 200, body: {} };
const seen = [];

before(async () => {
  healthify = createServer((req, res) => {
    seen.push({ url: req.url, key: req.headers['x-api-key'] });
    res.writeHead(reply.status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(reply.body));
  }).listen(0);
  await new Promise((resolve) => healthify.once('listening', resolve));
  url = `http://127.0.0.1:${healthify.address().port}/api`;
});

after(() => healthify.close());

const forecast = {
  lat: -6.91,
  lon: 107.61,
  risk_score: 70,
  risk_level: 'tinggi',
  rainy_days: 5,
  humid_days: 3,
  horizon_days: 7,
};

const start = (overrides) => startServer({ healthifyUrl: url, healthifyApiKey: 'test-key', ...overrides });

test('weather needs no login, passes only the counts on, and is cached', async () => {
  const server = await start();
  reply = { status: 200, body: forecast };
  seen.length = 0;

  const first = await server.call('GET', '/weather?city=bandung');
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, {
    city: 'bandung',
    name: 'Bandung',
    days: 7,
    rainyDays: 5,
    humidDays: 3,
    source: 'Healthify',
  });
  assert.equal((await server.call('GET', '/weather?city=bandung')).status, 200);
  assert.deepEqual(seen, [{ url: '/api/public/risk?lat=-6.91&lon=107.61', key: 'test-key' }]);
  server.close();
});

test('only listed cities are accepted', async () => {
  const server = await start();
  seen.length = 0;
  for (const query of ['', '?city=atlantis', '?city=constructor']) {
    assert.equal((await server.call('GET', `/weather${query}`)).status, 404);
  }
  assert.equal(seen.length, 0);
  server.close();
});

test('a failing or odd answer becomes 503 and is not cached', async () => {
  const server = await start();
  for (const bad of [
    { status: 401, body: { detail: 'API key salah' } },
    { status: 503, body: {} },
    { status: 200, body: { rainy_days: 'banyak' } },
  ]) {
    reply = bad;
    const res = await server.call('GET', '/weather?city=bogor');
    assert.equal(res.status, 503);
    assert.equal(res.body.error.code, 'WEATHER_UNAVAILABLE');
  }
  reply = { status: 200, body: forecast };
  assert.equal((await server.call('GET', '/weather?city=bogor')).status, 200);
  server.close();
});

test('without an API key Healthify is not called', async () => {
  const server = await start({ healthifyApiKey: '' });
  seen.length = 0;
  assert.equal((await server.call('GET', '/weather?city=bandung')).status, 503);
  assert.equal(seen.length, 0);
  server.close();
});
