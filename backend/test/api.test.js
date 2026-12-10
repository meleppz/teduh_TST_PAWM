import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { startServer } from './helpers.js';

describe('system and auth', () => {
  let api;
  before(async () => (api = await startServer()));
  after(() => api.close());

  it('answers /health without a token', async () => {
    const res = await api.call('GET', '/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });

  it('rejects a weak password and a duplicate email', async () => {
    const weak = await api.call('POST', '/auth/register', { body: { email: 'a@teduh.test', password: 'short' } });
    assert.equal(weak.status, 400);
    assert.equal(weak.body.error.code, 'VALIDATION_ERROR');

    // Long enough, but only letters or only digits.
    for (const password of ['hurufsaja', '1234567890']) {
      const res = await api.call('POST', '/auth/register', { body: { email: 'a@teduh.test', password } });
      assert.equal(res.status, 400);
    }

    const first = await api.call('POST', '/auth/register', { body: { email: 'dup@teduh.test', password: 'Password123' } });
    assert.equal(first.status, 201);
    const second = await api.call('POST', '/auth/register', { body: { email: 'DUP@teduh.test', password: 'Password123' } });
    assert.equal(second.status, 409);
    assert.equal(second.body.error.code, 'EMAIL_TAKEN');
  });

  it('logs in with the right password only, and puts the role in the token', async () => {
    await api.call('POST', '/auth/register', { body: { email: 'login@teduh.test', password: 'Password123' } });
    const bad = await api.call('POST', '/auth/login', { body: { email: 'login@teduh.test', password: 'wrong-password' } });
    assert.equal(bad.status, 401);

    const good = await api.call('POST', '/auth/login', { body: { email: 'login@teduh.test', password: 'Password123' } });
    assert.equal(good.status, 200);
    assert.equal(good.body.user.role, 'user');
    const me = await api.call('GET', '/me', { token: good.body.token });
    assert.equal(me.body.email, 'login@teduh.test');
  });

  it('requires a token for protected endpoints', async () => {
    assert.equal((await api.call('GET', '/me')).status, 401);
    assert.equal((await api.call('GET', '/mood-entries', { token: 'garbage' })).status, 401);
  });

  it('returns a JSON 404 for unknown endpoints', async () => {
    const res = await api.call('GET', '/nope');
    assert.ok([401, 404].includes(res.status));
  });
});

describe('mood check-ins', () => {
  let api;
  let user;
  before(async () => {
    api = await startServer();
    user = await api.newUser();
  });
  after(() => api.close());

  it('stores a valid check-in and rejects scores outside 1-5', async () => {
    const ok = await api.call('POST', '/mood-entries', {
      token: user.token,
      body: { mood: 4, energy: 3, emotions: ['Tenang'], contexts: ['Teman'] },
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.mood, 4);
    assert.deepEqual(ok.body.emotions, ['Tenang']);

    for (const body of [{ mood: 6 }, { mood: 0 }, { mood: 3, energy: 9 }, { mood: 3, emotions: ['Bahagia'] }]) {
      const bad = await api.call('POST', '/mood-entries', { token: user.token, body });
      assert.equal(bad.status, 400, JSON.stringify(body));
    }
  });

  it('lets a check-in of today be changed and deleted', async () => {
    const created = await api.call('POST', '/mood-entries', { token: user.token, body: { mood: 2 } });
    const id = created.body.id;

    const changed = await api.call('PATCH', `/mood-entries/${id}`, { token: user.token, body: { mood: 3 } });
    assert.equal(changed.status, 200);
    assert.equal(changed.body.mood, 3);

    assert.equal((await api.call('PATCH', `/mood-entries/${id}`, { token: user.token, body: {} })).status, 400);
    assert.equal((await api.call('DELETE', `/mood-entries/${id}`, { token: user.token })).status, 204);
    assert.equal((await api.call('GET', `/mood-entries/${id}`, { token: user.token })).status, 404);
  });

  it('locks check-ins that are not from today', async () => {
    const yesterday = new Date(Date.now() - 36 * 3600 * 1000).toISOString();
    const old = await api.call('POST', '/mood-entries', { token: user.token, body: { mood: 3, recordedAt: yesterday } });
    assert.equal(old.status, 201);

    const patch = await api.call('PATCH', `/mood-entries/${old.body.id}`, { token: user.token, body: { mood: 4 } });
    assert.equal(patch.status, 409);
    assert.equal(patch.body.error.code, 'ENTRY_LOCKED');
  });

  it('accepts a change made on the day of the check-in but sent later', async () => {
    const fresh = await api.newUser();
    const ago = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
    const make = async (recordedAt) =>
      (await api.call('POST', '/mood-entries', { token: fresh.token, body: { mood: 2, recordedAt } })).body.id;

    const when = ago(2);
    const id = await make(when);
    const patch = await api.call('PATCH', `/mood-entries/${id}`, { token: fresh.token, body: { mood: 4, changedAt: when } });
    assert.equal(patch.status, 200);
    assert.equal(patch.body.mood, 4);
    const remove = (entry, changedAt) =>
      api.call('DELETE', `/mood-entries/${entry}?changedAt=${encodeURIComponent(changedAt)}`, { token: fresh.token });
    assert.equal((await remove(id, when)).status, 204);

    // Not for a change made on another day, and not for one that arrives after more than a week.
    assert.equal((await remove(await make(ago(3)), ago(1))).status, 409);
    const longAgo = ago(10);
    assert.equal((await remove(await make(longAgo), longAgo)).status, 409);
  });

  it('lets a check-in filled in for an earlier day be corrected on the day it was typed in', async () => {
    const fresh = await api.newUser();
    const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000).toISOString();

    const created = await api.call('POST', '/mood-entries', {
      token: fresh.token,
      body: { mood: 2, recordedAt: threeDaysAgo, enteredAt: new Date().toISOString() },
    });
    assert.equal(created.status, 201);
    assert.ok(created.body.enteredAt);

    const { id } = created.body;
    assert.equal((await api.call('PATCH', `/mood-entries/${id}`, { token: fresh.token, body: { mood: 3 } })).status, 200);
    assert.equal((await api.call('DELETE', `/mood-entries/${id}`, { token: fresh.token })).status, 204);
  });

  it('refuses future check-ins and filling in too far back', async () => {
    const fresh = await api.newUser();
    const post = (body) => api.call('POST', '/mood-entries', { token: fresh.token, body });
    const now = new Date().toISOString();
    const days = (n) => new Date(Date.now() + n * 86_400_000).toISOString();

    assert.equal((await post({ mood: 3, recordedAt: days(2) })).status, 400);
    assert.equal((await post({ mood: 3, recordedAt: days(-20), enteredAt: now })).status, 400);
    assert.equal((await post({ mood: 3, enteredAt: now })).status, 400);
    assert.equal((await post({ mood: 3, recordedAt: days(-14), enteredAt: now })).status, 201);
    // An old check-in made offline and synced late (no enteredAt) is still accepted.
    assert.equal((await post({ mood: 3, recordedAt: days(-20) })).status, 201);
  });

  it('does not duplicate a check-in that is sent twice with the same recordedAt', async () => {
    const fresh = await api.newUser();
    const body = { mood: 4, recordedAt: new Date(Date.now() - 3600 * 1000).toISOString() };

    const first = await api.call('POST', '/mood-entries', { token: fresh.token, body });
    const again = await api.call('POST', '/mood-entries', { token: fresh.token, body });
    assert.equal(first.status, 201);
    assert.equal(again.status, 200);
    assert.equal(again.body.id, first.body.id);
    assert.equal((await api.call('GET', '/mood-entries', { token: fresh.token })).body.length, 1);

    // Another user sending the same moment still gets their own check-in.
    const other = await api.newUser();
    assert.equal((await api.call('POST', '/mood-entries', { token: other.token, body })).status, 201);
  });

  it("keeps one user's check-ins private from another", async () => {
    const other = await api.newUser();
    const mine = await api.call('POST', '/mood-entries', { token: user.token, body: { mood: 5 } });
    assert.equal((await api.call('GET', `/mood-entries/${mine.body.id}`, { token: other.token })).status, 404);
    assert.equal((await api.call('GET', '/mood-entries', { token: other.token })).body.length, 0);
  });

  it('averages mood per day', async () => {
    const fresh = await api.newUser();
    await api.call('POST', '/mood-entries', { token: fresh.token, body: { mood: 2 } });
    await api.call('POST', '/mood-entries', { token: fresh.token, body: { mood: 4 } });

    const res = await api.call('GET', '/mood-entries/daily-averages?days=7', { token: fresh.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.averages.length, 1);
    assert.equal(res.body.averages[0].average, 3);
    assert.equal(res.body.averages[0].entries, 2);

    assert.equal((await api.call('GET', '/mood-entries/daily-averages?days=10', { token: fresh.token })).status, 400);
  });
});

describe('WHO-5', () => {
  let api;
  before(async () => (api = await startServer()));
  after(() => api.close());

  it('scores answers times 4 and allows one submission per 14 days', async () => {
    const user = await api.newUser();
    const first = await api.call('POST', '/who5', { token: user.token, body: { answers: [3, 3, 3, 3, 3] } });
    assert.equal(first.status, 201);
    assert.equal(first.body.score, 60);
    assert.equal(first.body.wellbeingLow, false);

    const again = await api.call('POST', '/who5', { token: user.token, body: { answers: [3, 3, 3, 3, 3] } });
    assert.equal(again.status, 409);
    assert.equal(again.body.error.code, 'WHO5_NOT_DUE');
    assert.ok(again.body.error.details.nextAvailableAt);

    const status = await api.call('GET', '/who5/status', { token: user.token });
    assert.equal(status.body.due, false);
  });

  it('flags a score of 50 or lower as low', async () => {
    const user = await api.newUser();
    const res = await api.call('POST', '/who5', { token: user.token, body: { answers: [2, 2, 2, 2, 2] } });
    assert.equal(res.body.score, 40);
    assert.equal(res.body.wellbeingLow, true);
  });

  it('rejects the wrong number of answers or values outside 0-5', async () => {
    const user = await api.newUser();
    assert.equal((await api.call('POST', '/who5', { token: user.token, body: { answers: [1, 2, 3] } })).status, 400);
    assert.equal((await api.call('POST', '/who5', { token: user.token, body: { answers: [1, 2, 3, 4, 6] } })).status, 400);
  });
});

describe('coping', () => {
  let api;
  before(async () => (api = await startServer()));
  after(() => api.close());

  it('lists the catalogue', async () => {
    const user = await api.newUser();
    const res = await api.call('GET', '/coping/techniques', { token: user.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 10);
  });

  it('ranks by the real mood gain and ignores cancelled sessions', async () => {
    const user = await api.newUser();
    const t = user.token;

    // The default order puts napas-478 first. After results, grounding must beat it.
    await api.call('POST', '/coping/sessions', {
      token: t,
      body: { techniqueId: 'napas-478', emotion: 'Cemas', moodBefore: 2, moodAfter: 2, completed: true },
    });
    await api.call('POST', '/coping/sessions', {
      token: t,
      body: { techniqueId: 'kembali-ke-sekitar', emotion: 'Cemas', moodBefore: 2, moodAfter: 4, completed: true },
    });
    // Cancelled sessions must not count.
    await api.call('POST', '/coping/sessions', {
      token: t,
      body: { techniqueId: 'tulis-lalu-lepaskan', emotion: 'Cemas', moodBefore: 1, moodAfter: null, completed: false },
    });

    const res = await api.call('GET', '/coping/recommendations?emotion=Cemas', { token: t });
    assert.equal(res.body.sessionCount, 2);
    assert.equal(res.body.techniques[0].id, 'kembali-ke-sekitar');
    assert.equal(res.body.techniques[0].averageMoodChange, 2);
    // The cancelled one earned no place among the results: it counts as untried.
    assert.equal(res.body.techniques.find((x) => x.id === 'tulis-lalu-lepaskan').sessions, 0);
    // After the two with results come the other techniques that suit the emotion.
    assert.equal(res.body.techniques[2].id, 'napas-pelan');

    const none = await api.call('GET', '/coping/recommendations?emotion=Marah', { token: t });
    assert.equal(none.body.sessionCount, 0);
    assert.equal(none.body.techniques[0].id, 'redakan-amarah');

    // No emotion, or one without a table entry, keeps the catalogue order.
    for (const query of ['', '?emotion=Bingung', '?emotion=constructor']) {
      const plain = await api.call('GET', `/coping/recommendations${query}`, { token: t });
      assert.equal(plain.body.techniques[0].id, 'napas-478');
    }
  });

  it('keeps the recorded time and does not duplicate a session that is sent twice', async () => {
    const user = await api.newUser();
    const recordedAt = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
    const body = { techniqueId: 'napas-478', emotion: 'Cemas', moodBefore: 2, moodAfter: 4, completed: true, recordedAt };

    const first = await api.call('POST', '/coping/sessions', { token: user.token, body });
    const again = await api.call('POST', '/coping/sessions', { token: user.token, body });
    assert.equal(first.status, 201);
    assert.equal(first.body.createdAt, recordedAt);
    assert.equal(again.status, 200);
    assert.equal(again.body.id, first.body.id);
    assert.equal(again.body.moodChange, 2);

    const res = await api.call('GET', '/coping/recommendations?emotion=Cemas', { token: user.token });
    assert.equal(res.body.sessionCount, 1);
  });

  it('needs moodAfter for a finished session and a known technique', async () => {
    const user = await api.newUser();
    const noAfter = await api.call('POST', '/coping/sessions', {
      token: user.token,
      body: { techniqueId: 'napas-478', moodBefore: 2, completed: true },
    });
    assert.equal(noAfter.status, 400);
    const unknown = await api.call('POST', '/coping/sessions', {
      token: user.token,
      body: { techniqueId: 'tidak-ada', moodBefore: 2, moodAfter: 3, completed: true },
    });
    assert.equal(unknown.status, 404);
  });
});

describe('partner API, API keys and consent', () => {
  let api;
  let admin;
  let key;
  before(async () => {
    api = await startServer();
    admin = await api.adminToken();
    const created = await api.call('POST', '/admin/api-keys', { token: admin, body: { group: 'sehatdekat' } });
    assert.equal(created.status, 201);
    key = created.body.apiKey;
  });
  after(() => api.close());

  it('lets only an admin issue keys, and validates the group name', async () => {
    const user = await api.newUser();
    assert.equal((await api.call('POST', '/admin/api-keys', { token: user.token, body: { group: 'abc' } })).status, 403);
    assert.equal((await api.call('POST', '/admin/api-keys', { token: admin, body: { group: 'Bad Name!' } })).status, 400);
    assert.equal((await api.call('GET', '/admin/api-keys', { token: user.token })).status, 403);
  });

  it('never stores the key itself', async () => {
    const rows = api.db.prepare('SELECT key_hash, key_prefix FROM api_keys').all();
    assert.ok(rows.every((r) => r.key_hash !== key && !JSON.stringify(r).includes(key)));
    const list = await api.call('GET', '/admin/api-keys', { token: admin });
    assert.ok(!JSON.stringify(list.body).includes(key));
  });

  it('answers 401 for a missing or wrong key', async () => {
    const userId = '00000000-0000-0000-0000-000000000000';
    assert.equal((await api.call('GET', `/partner/users/${userId}/wellbeing-summary`)).status, 401);
    assert.equal((await api.call('GET', `/partner/users/${userId}/wellbeing-summary`, { key: 'tdh_wrong' })).status, 401);
  });

  it('answers 403 without consent, 200 with it, and 403 again after it is revoked', async () => {
    const user = await api.newUser();
    await api.call('POST', '/mood-entries', { token: user.token, body: { mood: 4 } });
    await api.call('POST', '/mood-entries', { token: user.token, body: { mood: 2 } });
    await api.call('POST', '/who5', { token: user.token, body: { answers: [3, 3, 3, 3, 3] } });

    const path = `/partner/users/${user.id}/wellbeing-summary`;
    const before = await api.call('GET', path, { key });
    assert.equal(before.status, 403);
    assert.equal(before.body.error.code, 'CONSENT_REQUIRED');

    assert.equal((await api.call('PUT', '/consents/sehatdekat', { token: user.token })).status, 200);
    const allowed = await api.call('GET', path, { key });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.body.averageMood7Days, 3);
    assert.equal(allowed.body.latestWho5Score, 60);
    assert.ok(allowed.body.updatedAt);

    assert.equal((await api.call('DELETE', '/consents/sehatdekat', { token: user.token })).status, 204);
    assert.equal((await api.call('GET', path, { key })).status, 403);
  });

  it('treats an unknown user like a user without consent', async () => {
    const res = await api.call('GET', '/partner/users/11111111-1111-1111-1111-111111111111/wellbeing-summary', { key });
    assert.equal(res.status, 403);
  });

  it('only accepts consent for registered groups', async () => {
    const user = await api.newUser();
    assert.equal((await api.call('PUT', '/consents/kelompok-tidak-ada', { token: user.token })).status, 404);
  });

  it('hides the aggregate index below 5 users and shows it from 5', async () => {
    const small = await startServer();
    const smallAdmin = await small.adminToken();
    const made = await small.call('POST', '/admin/api-keys', { token: smallAdmin, body: { group: 'jalanaman' } });
    const smallKey = made.body.apiKey;

    for (let i = 0; i < 4; i += 1) {
      const u = await small.newUser();
      await small.call('POST', '/mood-entries', { token: u.token, body: { mood: 3 } });
    }
    const hidden = await small.call('GET', '/partner/wellbeing-index?days=30', { key: smallKey });
    assert.equal(hidden.status, 200);
    assert.equal(hidden.body.available, false);
    assert.equal(hidden.body.users, null);
    assert.equal(hidden.body.averageMood, null);

    const fifth = await small.newUser();
    await small.call('POST', '/mood-entries', { token: fifth.token, body: { mood: 5 } });
    await small.call('POST', '/who5', { token: fifth.token, body: { answers: [5, 5, 5, 5, 5] } });
    const shown = await small.call('GET', '/partner/wellbeing-index?days=30', { key: smallKey });
    assert.equal(shown.body.available, true);
    assert.equal(shown.body.users, 5);
    assert.equal(shown.body.averageMood, 3.4);
    // Only one of the five took the WHO-5, so that average would be that person's own score.
    assert.equal(shown.body.averageWho5, null);
    small.close();
  });

  it('refuses the token of a deleted account', async () => {
    const gone = await api.newUser();
    await api.call('DELETE', '/me', { token: gone.token });
    assert.equal((await api.call('GET', '/me', { token: gone.token })).status, 401);
    assert.equal((await api.call('POST', '/mood-entries', { token: gone.token, body: { mood: 3 } })).status, 401);
  });

  it('answers 409, not 500, when one email is registered twice at once', async () => {
    const body = { email: 'kembar@teduh.test', password: 'Password123' };
    const both = await Promise.all([1, 2].map(() => api.call('POST', '/auth/register', { body })));
    assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
  });

  it('logs partner calls without any health data', async () => {
    const logs = api.db.prepare('SELECT group_slug, endpoint, status FROM access_logs').all();
    assert.ok(logs.length > 0);
    assert.ok(logs.every((l) => l.group_slug === 'sehatdekat'));
    assert.ok(logs.every((l) => !/mood|score/i.test(JSON.stringify(Object.values(l)).replace(/wellbeing/gi, ''))));
  });

  it('answers 401 once a key has been revoked', async () => {
    const created = await api.call('POST', '/admin/api-keys', { token: admin, body: { group: 'jejaknusa' } });
    const temp = created.body.apiKey;
    assert.equal((await api.call('GET', '/partner/wellbeing-index', { key: temp })).status, 200);
    assert.equal((await api.call('DELETE', `/admin/api-keys/${created.body.id}`, { token: admin })).status, 204);
    assert.equal((await api.call('GET', '/partner/wellbeing-index', { key: temp })).status, 401);
  });
});

describe('rate limiting', () => {
  it('answers 429 once a partner key goes over its limit', async () => {
    const api = await startServer({ partnerRateLimitPerMinute: 3 });
    const admin = await api.adminToken();
    const { body } = await api.call('POST', '/admin/api-keys', { token: admin, body: { group: 'sehatdekat' } });

    const statuses = [];
    for (let i = 0; i < 5; i += 1) {
      statuses.push((await api.call('GET', '/partner/wellbeing-index', { key: body.apiKey })).status);
    }
    assert.deepEqual(statuses, [200, 200, 200, 429, 429]);
    api.close();
  });
});

describe('account deletion', () => {
  it('removes the account and everything it owned', async () => {
    const api = await startServer();
    const user = await api.newUser();
    await api.call('POST', '/mood-entries', { token: user.token, body: { mood: 4 } });
    await api.call('POST', '/who5', { token: user.token, body: { answers: [3, 3, 3, 3, 3] } });
    await api.call('POST', '/coping/sessions', {
      token: user.token,
      body: { techniqueId: 'napas-478', moodBefore: 2, moodAfter: 3, completed: true },
    });

    assert.equal((await api.call('DELETE', '/me', { token: user.token })).status, 204);

    for (const table of ['users', 'mood_entries', 'who5_assessments', 'coping_sessions', 'consents']) {
      const count = api.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${table === 'users' ? 'id' : 'user_id'} = ?`).get(user.id).n;
      assert.equal(count, 0, table);
    }
    api.close();
  });
});
