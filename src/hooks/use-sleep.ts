import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import type { Night } from '@/services/sleepInsight';
import { loadSleep } from '@/services/tidurkuService';

/** Nights from a linked TidurKu account, newest last; empty when not linked or nothing fetched. */
export function useSleepNights(): Night[] {
  const [nights, setNights] = useState<Night[]>([]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadSleep()
        .then((state) => {
          if (!active) return;
          const found = state.status === 'linked' ? (state.data?.nights ?? []) : [];
          setNights([...found].sort((a, b) => a.day.localeCompare(b.day)));
        })
        .catch((error) => console.warn('Gagal memuat data tidur', error));
      return () => {
        active = false;
      };
    }, []),
  );

  return nights;
}
