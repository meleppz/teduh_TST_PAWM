import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { InfoCard } from '@/components/InfoCard';
import { Mascot } from '@/components/Mascot';
import { describeForecast, loadWeather, type WeatherState } from '@/services/weatherService';

const choose = () => router.push('/kota');

/**
 * The coming days' weather. With `hideWhenUnavailable` (the home screen) the card disappears
 * instead of showing a problem.
 */
export function WeatherCard({ hideWhenUnavailable = false }: { hideWhenUnavailable?: boolean }) {
  // Undefined until the first answer.
  const [state, setState] = useState<WeatherState | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadWeather()
        .then((result) => active && setState(result))
        .catch((error) => console.warn('Gagal memuat cuaca', error));
      return () => {
        active = false;
      };
    }, []),
  );

  if (!state) return null;

  if (state.status === 'noCity') {
    return (
      <InfoCard
        tone="white"
        title="Cuaca minggu ini"
        body="Pilih kotamu untuk melihat prakiraan hujan. Tanpa izin lokasi."
        actionLabel="Pilih kota"
        onAction={choose}
      />
    );
  }

  if (state.status === 'unavailable') {
    return hideWhenUnavailable ? null : (
      <InfoCard
        tone="white"
        title="Cuaca belum tersedia"
        body="Data cuaca belum bisa diambil. Coba lagi nanti."
        actionLabel="Ganti kota"
        onAction={choose}
      />
    );
  }

  return (
    <InfoCard
      tone="blueSoft"
      title={`Cuaca · ${state.forecast.name}`}
      body={`${describeForecast(state.forecast)}\nSumber: Healthify.`}
      onPress={choose}
      art={<Mascot name="look" width={64} />}
    />
  );
}
