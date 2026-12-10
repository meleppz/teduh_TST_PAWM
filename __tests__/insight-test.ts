import { loadInsights } from '@/services/insightService';
import { createTestDb } from './helpers/sqlite';

let mockDb: ReturnType<typeof createTestDb>;
jest.mock('@/services/db', () => ({ getDb: async () => mockDb.db }));

let n = 0;
function add(mood: number, context: string) {
  n += 1;
  mockDb.raw
    .prepare("INSERT INTO mood_entries (mood, energy, emotions, contexts, day, created_at) VALUES (?, 3, '[]', ?, ?, ?)")
    .run(mood, JSON.stringify([context]), `2026-11-${String(n).padStart(2, '0')}`, `2026-11-01T00:00:${String(n).padStart(2, '0')}Z`);
}

beforeEach(() => {
  mockDb = createTestDb();
  n = 0;
});

describe('wawasan', () => {
  it('terkunci sebelum 14 check-in', async () => {
    for (let i = 0; i < 13; i += 1) add(3, 'Kuliah');
    expect(await loadInsights()).toEqual({ status: 'locked', count: 13, needed: 14 });
  });

  it('menunjukkan konteks yang lebih ringan dan lebih berat dibanding rata-rata', async () => {
    for (let i = 0; i < 7; i += 1) add(4, 'Keluarga');
    for (let i = 0; i < 7; i += 1) add(2, 'Tugas');
    const state = await loadInsights();
    if (state.status !== 'ready') throw new Error('harus terbuka');
    expect(state.cards.map((c) => [c.kind, c.topic, c.delta])).toEqual([
      ['lighter', 'Keluarga', 1],
      ['heavier', 'Tugas', -1],
    ]);
    expect(state.cards[0].bars.map((b) => b.value)).toEqual([4, 3]);
  });

  it('tidak membuat pola dari selisih kecil', async () => {
    for (let i = 0; i < 14; i += 1) add(3, 'Teman');
    const state = await loadInsights();
    expect(state.status === 'ready' && state.cards).toEqual([]);
  });

  it('membandingkan mood sebelum dan sesudah coping setelah dua sesi', async () => {
    for (let i = 0; i < 14; i += 1) add(3, 'Teman');
    const insert = mockDb.raw.prepare(
      "INSERT INTO coping_sessions (technique_id, emotion, mood_before, mood_after, completed, created_at) VALUES ('napas-pelan', 'Cemas', ?, ?, 1, '2026-11-20T00:00:00Z')",
    );
    insert.run(2, 4);
    insert.run(3, 4);
    const state = await loadInsights();
    if (state.status !== 'ready') throw new Error('harus terbuka');
    expect(state.cards[0]).toMatchObject({ kind: 'coping', count: '2 sesi', delta: 1.5 });
  });
});
