import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { InfoCard } from '@/components/InfoCard';
import { Mascot } from '@/components/Mascot';
import { describeCitySleep, loadCitySleep, type CitySleepState } from '@/services/citySleepService';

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

  return (
    <InfoCard
      tone="blueSoft"
      title={`Tidur di ${state.sleep.name}`}
      body={`${describeCitySleep(state.sleep)}\nSumber: TidurKu.`}
      art={<Mascot name="look" width={64} />}
    />
  );
}
