import { INSIGHT_NEGATIVE, INSIGHT_POSITIVE } from '@/data/labels';

import { getDb } from './db';

/** Insights need at least 14 check-ins (FR-22). */
export const MIN_CHECKINS = 14;

/** A context needs this many check-ins before it is mentioned. */
const MIN_PER_CONTEXT = 3;
/** Smallest difference from the overall average worth mentioning. */
const MIN_DIFFERENCE = 0.3;

/** Rounded to the one decimal that is shown. */
const tenth = (value: number) => Math.round(value * 10) / 10;

export type InsightCard = {
  key: string;
  /** Lighter or heavier than usual in one context, or what the coping sessions did. */
  kind: 'lighter' | 'heavier' | 'coping';
  /** The context's name, or "Coping". */
  topic: string;
  count: string;
  title: string;
  /** Mood points of difference, from the same one-decimal values the bars show. */
  delta: number;
  bars: { label: string; value: number }[];
  footnote: string;
};

export type InsightState =
  | { status: 'locked'; count: number; needed: number }
  | { status: 'ready'; count: number; firstDay: string; lastDay: string; cards: InsightCard[] };

/**
 * Patterns that were observed in the user's own notes. They describe what happened and never
 * claim a cause or a diagnosis (FR-24). Sleep and weather need other services and are added
 * by the screen as "not linked yet" cards.
 */
export async function loadInsights(): Promise<InsightState> {
  const db = await getDb();

  const summary = await db.getFirstAsync<{ total: number; first: string | null; last: string | null }>(
    'SELECT COUNT(*) AS total, MIN(day) AS first, MAX(day) AS last FROM mood_entries',
  );
  const count = summary?.total ?? 0;
  if (count < MIN_CHECKINS || !summary?.first || !summary.last) {
    return { status: 'locked', count, needed: MIN_CHECKINS };
  }

  const rows = await db.getAllAsync<{ mood: number; contexts: string }>(
    'SELECT mood, contexts FROM mood_entries',
  );
  const overall = rows.reduce((sum, r) => sum + r.mood, 0) / rows.length;

  const byContext = new Map<string, number[]>();
  for (const row of rows) {
    for (const context of JSON.parse(row.contexts) as string[]) {
      byContext.set(context, [...(byContext.get(context) ?? []), row.mood]);
    }
  }

  const stats = [...byContext.entries()]
    .filter(([, moods]) => moods.length >= MIN_PER_CONTEXT)
    .map(([context, moods]) => {
      const average = moods.reduce((a, b) => a + b, 0) / moods.length;
      return { context, n: moods.length, average, difference: average - overall };
    });

  const cards: InsightCard[] = [];
  const contextCard = (kind: 'lighter' | 'heavier', stat: (typeof stats)[number], title: string): InsightCard => ({
    key: `${kind}-${stat.context}`,
    kind,
    topic: stat.context,
    count: `${stat.n} check-in`,
    title,
    delta: tenth(stat.average) - tenth(overall),
    bars: [
      { label: 'Konteks ini', value: tenth(stat.average) },
      { label: 'Rata-rata', value: tenth(overall) },
    ],
    footnote: 'Ini pengamatan, bukan penyebab.',
  });

  const best = [...stats].sort((a, b) => b.difference - a.difference)[0];
  if (best && best.difference >= MIN_DIFFERENCE) {
    const title = INSIGHT_POSITIVE[best.context] ?? `Lebih ringan saat ${best.context.toLowerCase()}`;
    cards.push(contextCard('lighter', best, title));
  }

  const hardest = [...stats].sort((a, b) => a.difference - b.difference)[0];
  if (hardest && hardest.difference <= -MIN_DIFFERENCE) {
    const title = INSIGHT_NEGATIVE[hardest.context] ?? `Saat ${hardest.context.toLowerCase()} terasa berat`;
    cards.push(contextCard('heavier', hardest, title));
  }

  const coping = await db.getFirstAsync<{ total: number; before: number | null; after: number | null }>(
    `SELECT COUNT(*) AS total, AVG(mood_before) AS before, AVG(mood_after) AS after
       FROM coping_sessions WHERE completed = 1 AND mood_after IS NOT NULL`,
  );
  if (coping && coping.total >= 2 && coping.before !== null && coping.after !== null) {
    cards.push({
      key: 'coping',
      kind: 'coping',
      topic: 'Coping',
      count: `${coping.total} sesi`,
      title: 'Jeda yang kamu pilih',
      delta: tenth(coping.after) - tenth(coping.before),
      bars: [
        { label: 'Sesudah', value: tenth(coping.after) },
        { label: 'Sebelum', value: tenth(coping.before) },
      ],
      footnote: 'Pengalamanmu bisa berbeda tiap hari.',
    });
  }

  return { status: 'ready', count, firstDay: summary.first, lastDay: summary.last, cards };
}
