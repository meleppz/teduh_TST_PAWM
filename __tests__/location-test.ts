import * as Location from 'expo-location';

import { api } from '@/services/apiClient';
import { getSleepInsightCopy } from '@/services/citySleepService';
import { getWeatherInsightCopy, loadWeather, locate, nearestCity } from '@/services/weatherService';

const mockSettings = new Map<string, unknown>();
jest.mock('@/services/settingsService', () => ({
  getSetting: async (key: string, fallback: unknown) => (mockSettings.has(key) ? mockSettings.get(key) : fallback),
  setSetting: async (key: string, value: unknown) => void mockSettings.set(key, value),
}));
jest.mock('@/services/apiClient', () => ({ api: { weather: jest.fn(), citySleep: jest.fn() } }));
jest.mock('expo-location', () => ({
  Accuracy: { Low: 2 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

const permission = (granted: boolean) =>
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted } as never);
const position = (latitude: number, longitude: number) =>
  jest.mocked(Location.getLastKnownPositionAsync).mockResolvedValue({ coords: { latitude, longitude } } as never);

beforeEach(() => {
  jest.resetAllMocks();
  mockSettings.clear();
});

describe('lokasi dan cuaca', () => {
  it('memilih kota terdekat, atau tidak sama sekali kalau terlalu jauh', () => {
    expect(nearestCity({ lat: -6.89, lon: 107.6 })).toBe('bandung');
    expect(nearestCity({ lat: 1.47, lon: 124.84 })).toBeNull();
  });

  it('tanpa izin tidak membaca posisi dan tidak memanggil server', async () => {
    permission(false);
    expect(await loadWeather()).toEqual({ status: 'off' });
    expect(Location.getLastKnownPositionAsync).not.toHaveBeenCalled();
    expect(api.weather).not.toHaveBeenCalled();
  });

  it('mengirim hanya nama kota ke server', async () => {
    permission(true);
    position(-6.92, 107.62);
    jest.mocked(api.weather).mockResolvedValue({ city: 'bandung' } as never);
    expect((await loadWeather()).status).toBe('ready');
    expect(api.weather).toHaveBeenCalledWith('bandung');
  });

  it('server cuaca gagal: kartu menjadi "belum tersedia", bukan crash', async () => {
    permission(true);
    position(-6.92, 107.62);
    jest.mocked(api.weather).mockRejectedValue(new Error('503'));
    expect(await loadWeather()).toEqual({ status: 'unavailable' });
  });

  it('posisi gagal dibaca: memakai kota terakhir', async () => {
    permission(true);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.mocked(Location.getLastKnownPositionAsync).mockRejectedValue(new Error('GPS mati'));
    expect(await locate()).toEqual({ status: 'unknown' });
    mockSettings.set('weather.city', 'depok');
    expect(await locate()).toEqual({ status: 'city', city: 'depok' });
  });

  it.each([
    [0, 'Langit cenderung bersahabat'],
    [2, 'Cuacanya berganti-ganti'],
    [4, 'Minggu yang cenderung basah'],
  ])('%i hari hujan: %s', (rainyDays, title) => {
    expect(getWeatherInsightCopy({ days: 7, rainyDays, humidDays: 0 } as never).title).toBe(title);
  });

  it.each([
    [64, 'kurang nyenyak'],
    [65, 'cukup stabil'],
    [80, 'sedang baik'],
  ])('skor tidur kota %i: %s', (score, words) => {
    expect(getSleepInsightCopy(score, 'Bandung').title).toContain(words);
  });
});
