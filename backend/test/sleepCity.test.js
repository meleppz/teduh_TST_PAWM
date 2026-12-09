import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';

import { startServer } from './helpers.js';

/** A stand-in for TidurKu's GET /public/aggregate/score. Tests never call the real one. */
let tidurku;
let url;
let reply = { status: 200, body: {} };
const seen = [];

before(async () => {
  tidurku = createServer((req, res) => {
    seen.push({ url: req.url, key: req.headers['x-api-key'] });
    res.writeHead(reply.status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(reply.body));
  }).listen(0);
  await new Promise((resolve) => tidurku.once('listening', resolve));
  url = `http://127.0.0.1:${tidurku.address().port}/api`;
});

after(() => tidurku.close());

const score = { city: 'Bandung', date: '2026-12-08', averageScore: 81.4, sampleSize: 8 };

const start = (overrides) => startServer({ tidurkuUrl: url, tidurkuApiKey: 'test-key', ...overrides });

test('city sleep score needs no login, sends only the city name, and is cached', async () => {
  const server = await start();
  reply = { status: 200, body: score };
  seen.length = 0;

  const first = await server.call('GET', '/sleep-city?city=bandung');
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, {
    city: 'bandung',
    name: 'Bandung',
    date: '2026-12-08',
    averageScore: 81.4,
    sampleSize: 8,
    source: 'TidurKu',
  });
  assert.equal((await server.call('GET', '/sleep-city?city=bandung')).status, 200);
  assert.deepEqual(seen, [{ url: '/api/public/aggregate/score?city=Bandung', key: 'test-key' }]);
  server.close();
});

test('only listed cities are accepted', async () => {
  const server = await start();
  seen.length = 0;
  for (const query of ['', '?city=atlantis', '?city=constructor']) {
    assert.equal((await server.call('GET', `/sleep-city${query}`)).status, 404);
  }
  assert.equal(seen.length, 0);
  server.close();
});

test('a city TidurKu has too little data for is 404, and is not asked again right away', async () => {
  const server = await start();
  reply = { status: 404, body: { code: 'NOT_ENOUGH_DATA', detail: 'Data agregat belum mencukupi.' } };
  seen.length = 0;
  for (let i = 0; i < 2; i += 1) {
    const res = await server.call('GET', '/sleep-city?city=jakarta');
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_ENOUGH_DATA');
  }
  assert.equal(seen.length, 1);
  server.close();
});

test('a failing or odd answer becomes 503 and is not cached', async () => {
  const server = await start();
  for (const bad of [
    { status: 401, body: { code: 'NOT_AUTHENTICATED' } },
    { status: 500, body: {} },
    { status: 200, body: { averageScore: 'bagus', sampleSize: 3, date: '2026-12-08' } },
    { status: 200, body: { averageScore: 80, sampleSize: -1, date: '2026-12-08' } },
  ]) {
    reply = bad;
    const res = await server.call('GET', '/sleep-city?city=bogor');
    assert.equal(res.status, 503);
    assert.equal(res.body.error.code, 'SLEEP_UNAVAILABLE');
  }
  reply = { status: 200, body: score };
  assert.equal((await server.call('GET', '/sleep-city?city=bogor')).status, 200);
  server.close();
});

test('without an API key TidurKu is not called', async () => {
  const server = await start({ tidurkuApiKey: '' });
  seen.length = 0;
  assert.equal((await server.call('GET', '/sleep-city?city=bandung')).status, 503);
  assert.equal(seen.length, 0);
  server.close();
});
