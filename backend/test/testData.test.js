import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { config } from '../src/config.js';
import { seedTestData } from '../src/testData.js';

import { startServer } from './helpers.js';

const options = { email: 'uji@teduh.test', password: 'Password123' };

describe('test accounts', () => {
  it('give another group an aggregate and a per-user summary, also after a later run', async () => {
    const api = await startServer();
    const admin = await api.adminToken();
    const { apiKey } = (await api.call('POST', '/admin/api-keys', { token: admin, body: { group: 'nomtan' } })).body;

    // Seeded a month ago, so the 7 day average has nothing to show.
    const old = await seedTestData(api.db, config, { ...options, now: new Date(Date.now() - 30 * 86_400_000) });
    const summary = () => api.call('GET', `/partner/users/${old[0].id}/wellbeing-summary`, { key: apiKey });
    assert.equal((await summary()).body.averageMood7Days, null);

    const fresh = await seedTestData(api.db, config, options);
    assert.deepEqual(fresh.map((a) => a.status), Array(5).fill('refreshed'));
    assert.equal(fresh[0].id, old[0].id);
    assert.equal(typeof (await summary()).body.averageMood7Days, 'number');

    const index = (await api.call('GET', '/partner/wellbeing-index', { key: apiKey })).body;
    assert.equal(index.users, 5);
    assert.equal(typeof index.averageMood, 'number');
    assert.equal(typeof index.averageWho5, 'number');

    // The test accounts share one city, so the city statistics have numbers right away.
    const city = (await api.call('GET', '/partner/wellbeing-index?city=bandung', { key: apiKey })).body;
    assert.equal(city.available, true);
    assert.equal(city.users, 5);
    api.close();
  });

  it('keep a revoked consent revoked and leave other accounts alone', async () => {
    const api = await startServer();
    const admin = await api.adminToken();
    await api.call('POST', '/admin/api-keys', { token: admin, body: { group: 'nomtan' } });
    const taken = await api.call('POST', '/auth/register', {
      body: { email: 'uji2@teduh.test', password: 'Password123', displayName: 'Orang lain' },
    });
    await api.call('POST', '/mood-entries', { token: taken.body.token, body: { mood: 1 } });

    const first = await seedTestData(api.db, config, options);
    assert.equal(first[1].status, 'skipped');
    const login = await api.call('POST', '/auth/login', { body: options });
    const token = login.body.token;
    assert.deepEqual((await api.call('GET', '/consent-groups', { token })).body, [{ group: 'nomtan' }]);
    assert.equal((await api.call('DELETE', '/consents/nomtan', { token })).status, 204);

    await seedTestData(api.db, config, options);
    assert.deepEqual((await api.call('GET', '/consents', { token })).body, []);
    assert.equal((await api.call('GET', '/mood-entries', { token: taken.body.token })).body.length, 1);
    api.close();
  });
});
