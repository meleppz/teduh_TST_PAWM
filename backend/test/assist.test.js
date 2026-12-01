import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { showsCrisisRisk } from '../src/services/crisis.js';
import { createAssistant, extractText } from '../src/services/gemini.js';

import { startServer } from './helpers.js';

/** A stand-in for Gemini that records what it was asked and answers with `reply`. */
function fakeAssistant(reply, { fail = false } = {}) {
  const calls = [];
  return {
    calls,
    available: true,
    async suggest(input) {
      calls.push(input);
      if (fail) throw Object.assign(new Error('down'), { code: 'TIMEOUT' });
      return typeof reply === 'function' ? reply(input) : reply;
    },
  };
}

const GOOD = { risk: false, techniqueId: 'kembali-ke-sekitar', message: 'Kedengarannya penuh, ya.', reason: 'Membantu kembali ke saat ini.' };
const story = (text, extra = {}) => ({ text, emotion: 'Cemas', consent: true, adult: true, ...extra });

/** Starts a server, registers a user, runs the test body, always closes. */
async function withServer(assistant, overrides, run) {
  const api = await startServer(overrides, { assistant });
  try {
    const user = await api.newUser();
    await run(api, (body) => api.call('POST', '/coping/assist', { token: user.token, body }), user);
  } finally {
    api.close();
  }
}

describe('crisis word check', () => {
  it('catches risk phrases in Indonesian and English', () => {
    for (const text of [
      'Aku pengen mati aja',
      'rasanya ingin bunuh diri',
      'gak mau hidup lagi',
      'aku nggak kuat hidup',
      'capek hidup banget',
      'aku mau menyakiti diri',
      'I want to die',
      'Mending MATI, deh!',
    ]) {
      assert.equal(showsCrisisRisk(text), true, text);
    }
  });

  it('lets ordinary complaints through', () => {
    for (const text of ['Deg-degan karena presentasi besok', 'Capek kuliah dan tugas numpuk', 'HP-ku mati terus', 'Pengen tidur']) {
      assert.equal(showsCrisisRisk(text), false, text);
    }
  });
});

describe('POST /coping/assist', () => {
  it('needs login, consent, and adult confirmation', async () => {
    const ai = fakeAssistant(GOOD);
    await withServer(ai, {}, async (api, assist) => {
      assert.equal((await api.call('POST', '/coping/assist', { body: story('halo') })).status, 401);

      for (const extra of [{ consent: false }, { adult: false }, { adult: 'true' }, { consent: undefined }]) {
        const res = await assist(story('halo', extra));
        assert.equal(res.status, 400, JSON.stringify(extra));
        assert.equal(res.body.error.code, 'CONSENT_REQUIRED');
      }
      assert.equal(ai.calls.length, 0);
    });
  });

  it('rejects an empty or too long story', async () => {
    await withServer(fakeAssistant(GOOD), {}, async (_api, assist) => {
      assert.equal((await assist(story('   '))).status, 400);
      assert.equal((await assist(story('a'.repeat(501)))).status, 400);
    });
  });

  it('answers with a catalogue technique from the AI', async () => {
    const ai = fakeAssistant(GOOD);
    await withServer(ai, {}, async (_api, assist) => {
      const res = await assist(story('Besok presentasi, deg-degan.'));
      assert.equal(res.status, 200);
      assert.equal(res.body.kind, 'suggestion');
      assert.equal(res.body.source, 'ai');
      assert.equal(res.body.technique.id, 'kembali-ke-sekitar');
      assert.equal(res.body.message, GOOD.message);
      assert.equal(ai.calls[0].emotion, 'Cemas');
    });
  });

  it('sends a risky story to crisis help without calling the AI', async () => {
    const ai = fakeAssistant(GOOD);
    await withServer(ai, {}, async (_api, assist) => {
      const res = await assist(story('Aku pengen mati.'));
      assert.deepEqual(res.body, { kind: 'crisis' });
      assert.equal(ai.calls.length, 0);
    });
  });

  it('still shows crisis help after the AI quota is used up', async () => {
    await withServer(fakeAssistant(GOOD), { aiPerMinute: 1 }, async (_api, assist) => {
      assert.equal((await assist(story('cerita biasa'))).status, 200);
      assert.equal((await assist(story('cerita lagi'))).status, 429);
      assert.deepEqual((await assist(story('aku ingin bunuh diri'))).body, { kind: 'crisis' });
    });
  });

  it('trusts the AI when it flags a risk', async () => {
    await withServer(fakeAssistant({ ...GOOD, risk: true }), {}, async (_api, assist) => {
      assert.deepEqual((await assist(story('semuanya gelap'))).body, { kind: 'crisis' });
    });
  });

  it('replaces sentences that talk about medicine or diagnoses', async () => {
    const bad = { ...GOOD, message: 'Sepertinya kamu depresi, coba minum obat.', reason: 'Dosis kecil saja.' };
    await withServer(fakeAssistant(bad), {}, async (_api, assist) => {
      const res = await assist(story('sedih terus'));
      assert.equal(res.body.kind, 'suggestion');
      assert.doesNotMatch(`${res.body.message} ${res.body.reason}`, /obat|depresi|dosis/i);
    });
  });

  it('falls back when the AI picks something outside the catalogue', async () => {
    await withServer(fakeAssistant({ ...GOOD, techniqueId: 'lari-maraton' }), {}, async (_api, assist) => {
      const res = await assist(story('cerita'));
      assert.equal(res.body.source, 'fallback');
      assert.equal(res.body.technique.id, 'napas-478');
    });
  });

  it('falls back to the personal ranking when the AI is down', async () => {
    await withServer(fakeAssistant(null, { fail: true }), {}, async (api, assist, user) => {
      await api.call('POST', '/coping/sessions', {
        token: user.token,
        body: { techniqueId: 'tulis-lalu-lepaskan', emotion: 'Cemas', moodBefore: 1, moodAfter: 4, completed: true },
      });
      const res = await assist(story('cerita'));
      assert.equal(res.status, 200);
      assert.equal(res.body.source, 'fallback');
      assert.equal(res.body.technique.id, 'tulis-lalu-lepaskan');
    });
  });

  it('works without any API key', async () => {
    const api = await startServer();
    const user = await api.newUser();
    const res = await api.call('POST', '/coping/assist', { token: user.token, body: story('cerita') });
    assert.equal(res.body.source, 'fallback');
    api.close();
  });

  it('never stores the story', async () => {
    await withServer(fakeAssistant(GOOD), {}, async (api, assist) => {
      const secret = 'kalimat-rahasia-unik-12345';
      await assist(story(secret));
      const tables = api.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
      for (const { name } of tables) {
        assert.ok(!JSON.stringify(api.db.prepare(`SELECT * FROM ${name}`).all()).includes(secret), name);
      }
    });
  });
});

describe('Gemini client', () => {
  const config = { geminiApiKey: 'test-key', geminiModel: 'test-model', geminiTimeoutMs: 1000 };
  const techniques = [{ id: 'napas-478', name: 'Napas', minutes: 2, description: 'x' }];
  const reply = { risk: false, techniqueId: 'napas-478', message: 'Hai', reason: 'Karena' };
  const respond = (payload, status = 200) => async () => new Response(JSON.stringify(payload), { status });

  it('sends the key in a header, asks not to store, and limits the choice to the catalogue', async () => {
    let seen;
    const assistant = createAssistant(config, async (url, init) => {
      seen = { url, init, body: JSON.parse(init.body) };
      return new Response(JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(reply) }] }] }));
    });
    assert.deepEqual(await assistant.suggest({ text: 'cerita', emotion: 'Cemas', techniques }), reply);
    assert.ok(!seen.url.includes('test-key'));
    assert.equal(seen.init.headers['x-goog-api-key'], 'test-key');
    assert.equal(seen.body.store, false);
    assert.equal(seen.body.model, 'test-model');
    assert.deepEqual(seen.body.response_format.schema.properties.techniqueId.enum, ['napas-478']);
  });

  it('reads each known response shape', () => {
    assert.equal(extractText({ output_text: 'a' }), 'a');
    assert.equal(extractText({ steps: [{ type: 'thought' }, { type: 'model_output', content: [{ text: 'b' }] }] }), 'b');
    assert.equal(extractText({ candidates: [{ content: { parts: [{ text: 'c' }] } }] }), 'c');
    assert.equal(extractText({}), '');
  });

  it('reports a clear code for HTTP errors, bad replies and a missing key', async () => {
    const run = (fetchImpl, cfg = config) => createAssistant(cfg, fetchImpl).suggest({ text: 't', techniques });
    await assert.rejects(run(respond({ error: {} }, 429)), { code: 'HTTP_429' });
    await assert.rejects(run(respond({ output_text: 'not json' })), { code: 'BAD_REPLY' });
    await assert.rejects(run(respond({ output_text: '{"risk":false}' })), { code: 'BAD_REPLY' });
    await assert.rejects(run(respond({}), { ...config, geminiApiKey: '' }), { code: 'NOT_CONFIGURED' });
    await assert.rejects(run(async () => { throw new TypeError('offline'); }), { code: 'NETWORK' });
  });
});
