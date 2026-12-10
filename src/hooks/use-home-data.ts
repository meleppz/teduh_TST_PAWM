import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { COPING_EMOTIONS, COPING_TECHNIQUES, type CopingTechnique } from '@/data/copingSeed';
import { getRecommendation } from '@/services/copingService';
import { shouldSuggestProfessional } from '@/services/crisisService';
import { loadInsights, type InsightState } from '@/services/insightService';
import {
  countActiveDays,
  getDailyAverages,
  getLatestEntry,
  getLatestEntryForDay,
  type MoodEntry,
} from '@/services/moodService';
import { isWho5Due } from '@/services/who5Service';
import { addDays, localDay } from '@/utils/date';

import { useRestoreTick } from './use-restore-tick';

export type HomeData = {
  loading: boolean;
  todayEntry: MoodEntry | null;
  /** Days with a check-in during the last 30 days (today included). */
  activeDays: number;
  /** Average mood per local day for the last 7 days. */
  week: Record<string, number>;
  who5Due: boolean;
  showSupport: boolean;
  /** One technique to offer, chosen like on the Coping tab. */
  technique: CopingTechnique;
  insight: InsightState | null;
};

const INITIAL: HomeData = {
  loading: true,
  todayEntry: null,
  activeDays: 0,
  week: {},
  who5Due: false,
  showSupport: false,
  technique: COPING_TECHNIQUES[0],
  insight: null,
};

async function suggestTechnique(): Promise<CopingTechnique> {
  const latest = await getLatestEntry();
  const emotion = latest?.emotions.find((e) => (COPING_EMOTIONS as readonly string[]).includes(e));
  const { techniques } = await getRecommendation(emotion ?? null);
  return techniques[0] ?? COPING_TECHNIQUES[0];
}

/** Loads everything Beranda needs; refreshes whenever the screen regains focus. */
export function useHomeData(): HomeData {
  const [data, setData] = useState<HomeData>(INITIAL);

  const restored = useRestoreTick();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void restored; // new data arrived from the server: load again
      (async () => {
        try {
          const now = new Date();
          const [todayEntry, activeDays, rows, who5Due, showSupport, technique, insight] = await Promise.all([
            getLatestEntryForDay(localDay(now)),
            countActiveDays(localDay(addDays(now, -29))),
            getDailyAverages(localDay(addDays(now, -6))),
            isWho5Due(now),
            shouldSuggestProfessional(now),
            suggestTechnique(),
            loadInsights(),
          ]);
          const week = Object.fromEntries(rows.map((row) => [row.day, row.average]));
          if (active) {
            setData({ loading: false, todayEntry, activeDays, week, who5Due, showSupport, technique, insight });
          }
        } catch (error) {
          console.warn('Gagal memuat data Beranda', error);
          if (active) setData({ ...INITIAL, loading: false });
        }
      })();
      return () => {
        active = false;
      };
    }, [restored]),
  );

  return data;
}
