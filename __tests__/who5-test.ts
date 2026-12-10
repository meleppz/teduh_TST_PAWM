import { computeWho5Score, isLowScore, saveAssessment } from '@/services/who5Service';
import { createTestDb } from './helpers/sqlite';

let mockDb: ReturnType<typeof createTestDb>;
jest.mock('@/services/db', () => ({ getDb: async () => mockDb.db }));
jest.mock('@/services/syncService', () => ({ requestSync: jest.fn() }));

beforeEach(() => {
  mockDb = createTestDb();
});

describe('WHO-5', () => {
  it('skor 0-100 dari jumlah jawaban dikali 4', () => {
    expect(computeWho5Score([0, 0, 0, 0, 0])).toBe(0);
    expect(computeWho5Score([3, 2, 4, 1, 5])).toBe(60);
    expect(computeWho5Score([5, 5, 5, 5, 5])).toBe(100);
  });

  it('menolak jawaban kurang atau di luar 0-5', () => {
    expect(() => computeWho5Score([1, 2, 3])).toThrow('kelima');
    expect(() => computeWho5Score([6, 0, 0, 0, 0])).toThrow('0 sampai 5');
  });

  it('skor 50 ke bawah dianggap rendah', () => {
    expect([isLowScore(50), isLowScore(52)]).toEqual([true, false]);
  });

  it('hanya bisa diisi sekali per 14 hari', async () => {
    const answers = [3, 3, 3, 3, 3];
    await saveAssessment(answers, new Date('2026-11-01T00:00:00Z'));
    await expect(saveAssessment(answers, new Date('2026-11-14T00:00:00Z'))).rejects.toThrow('belum bisa');
    await saveAssessment(answers, new Date('2026-11-15T00:00:00Z'));
    expect(mockDb.count('wellbeing_assessments')).toBe(2);
  });
});
