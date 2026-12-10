import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { DataCard } from '@/components/DataCard';
import { getSleepInsightCopy, loadCitySleep, type CitySleepState } from '@/services/citySleepService';
import { formatDayMonth, parseDay } from '@/utils/date';

/** Sleep in the user's city. Nothing is shown until TidurKu has enough data for that city. */
export function CitySleepCard() {
  const [state, setState] = useState<CitySleepState | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadCitySleep()
        .then((result) => active && setState(result))
        .catch((error) => console.warn('Gagal memuat tidur kota', error));
      return () => {
        active = false;
      };
    }, []),
  );

  if (!state || state.status === 'hidden') return null;

  const { name, averageScore, sampleSize, date } = state.sleep;
  const score = Math.round(averageScore);

  return (
    <DataCard
      icon="moon"
      source={`TidurKu · ${name}`}
      highlight={`Skor ${score}`}
      {...getSleepInsightCopy(score, name)}
      footnote={`Rata-rata ${sampleSize} pengguna TidurKu, ${formatDayMonth(parseDay(date.slice(0, 10)))}.`}
      mascot="sleep"
    />
  );
}
