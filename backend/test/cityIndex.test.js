import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { startServer } from './helpers.js';

/** Registers `count` users in `city` who each logged one mood. `moods` repeats over the users. */
async function usersIn(api, city, count, moods = [3]) {
  const made = [];
  for (let i = 0; i < count; i += 1) {
    const user = await api.newUser();
    if (city) assert.equal((await api.call('PUT', '/me/city', { token: user.token, body: { city } })).status, 200);
    await api.call('POST', '/mood-entries', { token: user.token, body: { mood: moods[i % moods.length] } });
    made.push(user);
  }
  return made;
}

describe('city index', () => {
  it('lets a user share a city, change it and stop sharing', async () => {
    const api = await startServer();
    const user = await api.newUser();
    assert.deepEqual((await api.call('GET', '/me/city', { token: user.token })).body, { city: null });
    assert.equal((await api.call('PUT', '/me/city', { token: user.token, body: { city: 'bandung' } })).status, 200);
    assert.deepEqual((await api.call('GET', '/me/city', { token: user.token })).body, { city: 'bandung' });
    assert.equal((await api.call('PUT', '/me/city', { token: user.token, body: { city: null } })).status, 200);
    assert.deepEqual((await api.call('GET', '/me/city', { token: user.token })).body, { city: null });
    api.close();
  });

  it('refuses a city outside the list and needs a login', async () => {
    const api = await startServer();
    const user = await api.newUser();
    assert.equal((await api.call('PUT', '/me/city', { token: user.token, body: { city: 'atlantis' } })).status, 400);
    assert.equal((await api.call('PUT', '/me/city', { token: user.token, body: {} })).status, 400);
    assert.equal((await api.call('PUT', '/me/city', { body: { city: 'bandung' } })).status, 401);
    api.close();
  });

  it('hides a city below 5 users and shows it from 5, counting only that city', async () => {
    const api = await startServer();
    const { apiKey } = (
      await api.call('POST', '/admin/api-keys', { token: await api.adminToken(), body: { group: 'nomtan' } })
    ).body;
    await usersIn(api, 'jakarta', 5, [1]); // another city must not leak in
    await usersIn(api, 'bandung', 4, [4]);
    await usersIn(api, null, 3, [5]); // never shared a city: counted in no city

    const hidden = await api.call('GET', '/partner/wellbeing-index?city=bandung', { key: apiKey });
    assert.equal(hidden.status, 200);
    assert.equal(hidden.body.city, 'bandung');
    assert.equal(hidden.body.name, 'Bandung');
    assert.equal(hidden.body.available, false);
    assert.equal(hidden.body.users, null);
    assert.equal(hidden.body.averageMood, null);

    await usersIn(api, 'bandung', 1, [4]);
    const shown = await api.call('GET', '/partner/wellbeing-index?city=bandung', { key: apiKey });
    assert.equal(shown.body.available, true);
    assert.equal(shown.body.users, 5);
    assert.equal(shown.body.averageMood, 4);
    // Nobody in Bandung took the WHO-5, so there is no average to show.
    assert.equal(shown.body.averageWho5, null);

    const all = await api.call('GET', '/partner/wellbeing-index', { key: apiKey });
    // 5 in Jakarta, 5 in Bandung, 3 without a city: everyone, whatever city they chose.
    assert.equal(all.body.users, 13);
    assert.equal('city' in all.body, false);
    api.close();
  });

  it('averages the WHO-5 of the city from 5 users who took it', async () => {
    const api = await startServer();
    const { apiKey } = (
      await api.call('POST', '/admin/api-keys', { token: await api.adminToken(), body: { group: 'nomtan' } })
    ).body;
    const people = await usersIn(api, 'bandung', 5, [3]);
    for (const person of people) {
      await api.call('POST', '/who5', { token: person.token, body: { answers: [5, 5, 5, 5, 5] } });
    }
    const res = await api.call('GET', '/partner/wellbeing-index?city=bandung', { key: apiKey });
    assert.equal(res.body.averageWho5, 100);
    api.close();
  });

  it('drops a user from the city when they stop sharing', async () => {
    const api = await startServer();
    const { apiKey } = (
      await api.call('POST', '/admin/api-keys', { token: await api.adminToken(), body: { group: 'nomtan' } })
    ).body;
    const people = await usersIn(api, 'bandung', 5);
    const url = '/partner/wellbeing-index?city=bandung';
    assert.equal((await api.call('GET', url, { key: apiKey })).body.available, true);
    await api.call('PUT', '/me/city', { token: people[0].token, body: { city: null } });
    assert.equal((await api.call('GET', url, { key: apiKey })).body.available, false);
    api.close();
  });

  it('answers 404 for an unknown city', async () => {
    const api = await startServer();
    const { apiKey } = (
      await api.call('POST', '/admin/api-keys', { token: await api.adminToken(), body: { group: 'nomtan' } })
    ).body;
    assert.equal((await api.call('GET', '/partner/wellbeing-index?city=atlantis', { key: apiKey })).status, 404);
    assert.equal((await api.call('GET', '/partner/wellbeing-index?city=bandung')).status, 401);
    api.close();
  });

  it('lists only the cities that reach 5 users', async () => {
    const api = await startServer();
    const { apiKey } = (
      await api.call('POST', '/admin/api-keys', { token: await api.adminToken(), body: { group: 'nomtan' } })
    ).body;
    await usersIn(api, 'bandung', 5, [2]);
    await usersIn(api, 'jakarta', 5, [4]);
    await usersIn(api, 'medan', 4, [5]); // too small: must not show up at all

    const res = await api.call('GET', '/partner/wellbeing-index/cities?days=30', { key: apiKey });
    assert.equal(res.status, 200);
    assert.equal(res.body.periodDays, 30);
    assert.deepEqual(
      res.body.cities.map((c) => [c.city, c.name, c.users, c.averageMood]),
      [
        ['bandung', 'Bandung', 5, 2],
        ['jakarta', 'Jakarta', 5, 4],
      ],
    );
    assert.equal((await api.call('GET', '/partner/wellbeing-index/cities')).status, 401);
    api.close();
  });
});
