import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import {
  getDailyAverages,
  getRecentEntries,
  type MoodEntry,
} from '@/services/moodService';
import { listAssessments, type Assessment } from '@/services/who5Service';
import { useRestoreTick } from './use-restore-tick';

export type HistoryData = {
  loading: boolean;
  /** Latest two check-ins, newest first. */
  recent: MoodEntry[];
  /** Average mood per local day (`YYYY-MM-DD`). Covers every day with a check-in. */
  averages: Record<string, number>;
  /** WHO-5 results, oldest first. */
  assessments: Assessment[];
};

const INITIAL: HistoryData = { loading: true, recent: [], averages: {}, assessments: [] };

/** Loads what the Riwayat tab needs; refreshes whenever the tab regains focus. */
export function useHistoryData(): HistoryData {
  const [data, setData] = useState<HistoryData>(INITIAL);

  const restored = useRestoreTick();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void restored; // new data arrived from the server: load again
      (async () => {
        try {
          const [recent, averageRows, assessments] = await Promise.all([
            getRecentEntries(2),
            // All of them: Riwayat can be paged back to the first check-in.
            getDailyAverages('0000-01-01'),
            listAssessments(6),
          ]);
          const averages = Object.fromEntries(averageRows.map((r) => [r.day, r.average]));
          if (active) setData({ loading: false, recent, averages, assessments });
        } catch (error) {
          console.warn('Gagal memuat riwayat', error);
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
