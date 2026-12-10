import { addDays, formatDayRange, formatRelativeDay, localDay, parseDay, partOfDay, weekDays } from '@/utils/date';

describe('tanggal', () => {
  it('membaca dan menulis hari lokal, termasuk lintas bulan', () => {
    expect(localDay(parseDay('2026-12-01'))).toBe('2026-12-01');
    expect(localDay(addDays(parseDay('2026-12-01'), -1))).toBe('2026-11-30');
  });

  it('satu minggu dimulai hari Senin', () => {
    const days = weekDays(parseDay('2026-12-13')).map((d) => localDay(d));
    expect(days).toHaveLength(7);
    expect([days[0], days[6]]).toEqual(['2026-12-07', '2026-12-13']);
  });

  it('menulis rentang dan hari relatif dalam bahasa Indonesia', () => {
    expect(formatDayRange(parseDay('2026-11-09'), parseDay('2026-11-22'))).toBe('9–22 November');
    expect(formatDayRange(parseDay('2026-10-28'), parseDay('2026-11-22'))).toBe('28 Oktober–22 November');
    const now = parseDay('2026-12-10');
    expect(formatRelativeDay(now, now)).toBe('Hari ini');
    expect(formatRelativeDay(parseDay('2026-12-09'), now)).toBe('Kemarin');
  });

  it.each([[6, 'pagi'], [11, 'siang'], [15, 'sore'], [18, 'malam']])('jam %i disebut %s', (hour, part) => {
    expect(partOfDay(new Date(2026, 11, 10, hour))).toBe(part);
  });
});
