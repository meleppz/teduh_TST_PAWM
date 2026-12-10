import { ApiError, NetworkError } from '@/services/api';
import { api } from '@/services/apiClient';
import {
  enableSyncUnlessTurnedOff,
  isSyncEnabled,
  setSyncEnabled,
  setSyncToken,
  syncNow,
} from '@/services/syncService';
import { createTestDb } from './helpers/sqlite';

let mockDb: ReturnType<typeof createTestDb>;
const mockSettings = new Map<string, unknown>();
jest.mock('@/services/db', () => ({ getDb: async () => mockDb.db }));
jest.mock('@/services/settingsService', () => ({
  getSetting: async (key: string, fallback: unknown) => (mockSettings.has(key) ? mockSettings.get(key) : fallback),
  setSetting: async (key: string, value: unknown) => void mockSettings.set(key, value),
}));
jest.mock('@/services/apiClient', () => ({
  api: {
    listMoodEntries: jest.fn(),
    listAssessments: jest.fn(),
    createMoodEntry: jest.fn(),
    updateMoodEntry: jest.fn(),
    deleteMoodEntry: jest.fn(),
    createAssessment: jest.fn(),
    createCopingSession: jest.fn(),
  },
}));

const at = '2026-12-09T03:00:00.000Z';
const server = { id: 7, mood: 2, energy: null, emotions: [], contexts: [], createdAt: at };
const addLocal = () =>
  mockDb.raw
    .prepare("INSERT INTO mood_entries (mood, energy, emotions, contexts, day, created_at) VALUES (4, 3, '[]', '[]', '2026-12-09', ?)")
    .run('2026-12-09T05:00:00.000Z');

beforeEach(() => {
  mockDb = createTestDb();
  mockSettings.clear();
  jest.resetAllMocks();
  jest.mocked(api.listMoodEntries).mockResolvedValue([]);
  jest.mocked(api.listAssessments).mockResolvedValue([]);
  jest.mocked(api.createMoodEntry).mockResolvedValue({ id: 100 } as never);
  setSyncToken('token');
});

describe('cadangan ke server', () => {
  it('menyala saat masuk akun, kecuali pernah dimatikan', async () => {
    await enableSyncUnlessTurnedOff();
    expect(await isSyncEnabled()).toBe(true);
    await setSyncEnabled(false);
    await enableSyncUnlessTurnedOff();
    expect(await isSyncEnabled()).toBe(false);
    expect((await syncNow()).status).toBe('disabled');
  });

  it('mengirim catatan baru sekali saja', async () => {
    await enableSyncUnlessTurnedOff();
    addLocal();
    expect(await syncNow()).toMatchObject({ status: 'ok', pushed: 1 });
    expect(await syncNow()).toMatchObject({ status: 'ok', pushed: 0 });
    expect(api.createMoodEntry).toHaveBeenCalledTimes(1);
  });

  it('memulihkan catatan dari server tanpa menggandakan', async () => {
    await enableSyncUnlessTurnedOff();
    jest.mocked(api.listMoodEntries).mockResolvedValue([server] as never);
    expect(await syncNow({ restore: true })).toMatchObject({ status: 'ok', restored: 1 });
    expect(await syncNow({ restore: true })).toMatchObject({ restored: 0 });
    expect(mockDb.count('mood_entries')).toBe(1);
  });

  it.each([
    ['offline', new NetworkError('OFFLINE', 'putus')],
    ['failed', new ApiError(503, 'DOWN', 'server mati')],
  ])('%s: catatan tetap di ponsel dan dikirim di percobaan berikutnya', async (status, error) => {
    await enableSyncUnlessTurnedOff();
    addLocal();
    jest.mocked(api.createMoodEntry).mockRejectedValueOnce(error);
    expect((await syncNow()).status).toBe(status);
    expect(mockDb.count('mood_entries')).toBe(1);
    expect(await syncNow()).toMatchObject({ status: 'ok', pushed: 1 });
  });
});
