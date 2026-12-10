import { addMoodEntry, backfillDays, BACKFILL_DAYS, canEditEntry, deleteMoodEntry, getDailyAverages } from '@/services/moodService';
import { createTestDb } from './helpers/sqlite';

let mockDb: ReturnType<typeof createTestDb>;
jest.mock('@/services/db', () => ({ getDb: async () => mockDb.db }));
jest.mock('@/services/syncService', () => ({
  requestSync: jest.fn(),
  markMoodEdited: jest.fn(async () => {}),
  markMoodDeleted: jest.fn(async () => {}),
}));

const now = new Date(2026, 11, 10, 9, 30);
const entry = { mood: 4, energy: 3, emotions: ['Tenang'], contexts: ['Teman'] };

beforeEach(() => {
  mockDb = createTestDb();
});

describe('check-in mood', () => {
  it('bisa diisi mundur sampai 14 hari', () => {
    const days = backfillDays(now);
    expect(BACKFILL_DAYS).toBe(14);
    expect([days[0], days[13]]).toEqual(['2026-12-09', '2026-11-26']);
  });

  it('menyimpan hari yang terlewat dan menandai kapan diketik', async () => {
    const saved = await addMoodEntry(entry, now, '2026-11-26');
    expect(saved.day).toBe('2026-11-26');
    expect(saved.enteredAt).toBe(now.toISOString());
    expect(canEditEntry(saved, now)).toBe(true);
  });

  it('menolak lebih dari 14 hari, hari depan, dan skor di luar 1-5', async () => {
    await expect(addMoodEntry(entry, now, '2026-11-25')).rejects.toThrow('14 hari');
    await expect(addMoodEntry(entry, now, '2026-12-11')).rejects.toThrow('14 hari');
    await expect(addMoodEntry({ ...entry, mood: 6 }, now)).rejects.toThrow('mood');
    await expect(addMoodEntry({ ...entry, energy: 0 }, now)).rejects.toThrow('energi');
    expect(mockDb.count('mood_entries')).toBe(0);
  });

  it('catatan hari lain tidak bisa dihapus', async () => {
    const saved = await addMoodEntry(entry, now);
    const tomorrow = new Date(2026, 11, 11, 9, 30);
    await expect(deleteMoodEntry(saved.id, tomorrow)).rejects.toThrow('hari yang sama');
    await deleteMoodEntry(saved.id, now);
    expect(mockDb.count('mood_entries')).toBe(0);
  });

  it('menghitung rata-rata per hari', async () => {
    await addMoodEntry({ ...entry, mood: 2 }, now);
    await addMoodEntry({ ...entry, mood: 5 }, new Date(2026, 11, 10, 20, 0));
    expect(await getDailyAverages('2026-12-01')).toEqual([{ day: '2026-12-10', average: 3.5 }]);
  });
});
