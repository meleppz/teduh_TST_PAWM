import { localDay } from '@/utils/date';
import { formatAverage } from '@/utils/format';

/** The bottom of the healthy range for adults, in minutes. */
export const ENOUGH_SLEEP_MINUTES = 7 * 60;
/** Each side of the comparison needs this many days. */
const MIN_DAYS = 3;
/** Smallest difference in mood worth mentioning. */
const MIN_DIFFERENCE = 0.3;

/** How long someone slept before waking up on `day`. */
export type Night = { day: string; minutes: number };

/** Adds up sleep per local day of waking up, so a nap counts toward that day too. */
export function toNights(sessions: { endAt: string; durationMinutes: number }[]): Night[] {
  const total = new Map<string, number>();
  for (const session of sessions) {
    const day = localDay(new Date(session.endAt));
    total.set(day, (total.get(day) ?? 0) + session.durationMinutes);
  }
  return [...total].map(([day, minutes]) => ({ day, minutes })).sort((a, b) => a.day.localeCompare(b.day));
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/**
 * Compares the mood on days after enough sleep with the other days. It describes what happened and
 * never claims a cause (FR-24).
 */
export function describeSleep(nights: Night[], moods: { day: string; average: number }[]): { title: string; body: string } {
  const moodOf = new Map(moods.map((m) => [m.day, m.average]));
  const enough: number[] = [];
  const short: number[] = [];
  for (const night of nights) {
    const mood = moodOf.get(night.day);
    if (mood === undefined) continue;
    (night.minutes >= ENOUGH_SLEEP_MINUTES ? enough : short).push(mood);
  }

  if (enough.length < MIN_DAYS || short.length < MIN_DAYS) {
    return {
      title: 'Tidur · Mengumpulkan data',
      body: `Hari yang punya catatan tidur dan mood: ${enough.length} setelah tidur 7 jam atau lebih, ${short.length} setelah tidur kurang. Perlu minimal ${MIN_DAYS} untuk masing-masing.`,
    };
  }

  const difference = mean(enough) - mean(short);
  const title =
    difference >= MIN_DIFFERENCE
      ? 'Lebih ringan setelah tidur cukup'
      : difference <= -MIN_DIFFERENCE
        ? 'Tidur cukup belum terasa lebih ringan'
        : 'Mood-mu mirip, tidur cukup atau tidak';
  return {
    title,
    body: `Setelah tidur 7 jam atau lebih (${enough.length} hari), rata-rata mood-mu ${formatAverage(mean(enough))}. Setelah kurang dari 7 jam (${short.length} hari), ${formatAverage(mean(short))}. Ini pengamatan, bukan penyebab.`,
  };
}
