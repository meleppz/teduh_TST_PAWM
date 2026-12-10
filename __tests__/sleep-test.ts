import { describeSleep, toNights } from '@/services/sleepInsight';

const day = (i: number) => `2026-11-0${i}`;
const nights = [1, 2, 3, 4, 5, 6].map((i) => ({ day: day(i), minutes: i <= 3 ? 480 : 300 }));
const moods = (good: number, bad: number) => nights.map((n, i) => ({ day: n.day, average: i < 3 ? good : bad }));

describe('data tidur TidurKu', () => {
  it('menjumlahkan tidur per hari bangun', () => {
    const result = toNights([
      { endAt: new Date(2026, 10, 2, 6).toISOString(), durationMinutes: 360 },
      { endAt: new Date(2026, 10, 2, 14).toISOString(), durationMinutes: 60 },
    ]);
    expect(result).toEqual([{ day: '2026-11-02', minutes: 420 }]);
  });

  it('menunggu minimal 3 hari di tiap sisi', () => {
    expect(describeSleep(nights.slice(0, 4), moods(4, 2)).title).toBe('Tidur · Mengumpulkan data');
  });

  it.each([
    [4, 2, 'Lebih ringan setelah tidur cukup'],
    [2, 4, 'Tidur cukup belum terasa lebih ringan'],
    [3, 3, 'Mood-mu mirip, tidur cukup atau tidak'],
  ])('mood %i vs %i: %s', (good, bad, title) => {
    expect(describeSleep(nights, moods(good, bad)).title).toBe(title);
  });
});
