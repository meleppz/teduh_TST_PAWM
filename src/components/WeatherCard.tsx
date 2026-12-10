import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { CardLink, DataCard } from '@/components/DataCard';
import { InfoCard } from '@/components/InfoCard';
import { useAuth } from '@/context/AuthContext';
import { getWeatherInsightCopy, followStatisticsCity, loadWeather, type WeatherState } from '@/services/weatherService';

const openLocation = () => router.push('/kota');

const PROBLEMS = {
  unknown: 'Lokasimu belum terbaca. Pastikan GPS atau layanan lokasi menyala.',
  outside: 'Belum ada data untuk daerahmu. Teduh baru mencakup 15 kota.',
  unavailable: 'Data cuaca belum bisa diambil. Coba lagi nanti.',
};

/** Loads the weather; refreshes whenever the screen regains focus. */
export function useWeather(): WeatherState | undefined {
  // Undefined until the first answer.
  const [state, setState] = useState<WeatherState | undefined>(undefined);
  const { token } = useAuth();

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadWeather()
        .then((result) => {
          if (active) setState(result);
          if (token && result.status === 'ready') void followStatisticsCity(token, result.forecast.city);
        })
        .catch((error) => console.warn('Gagal memuat cuaca', error));
      return () => {
        active = false;
      };
    }, [token]),
  );

  return state;
}

type Props = { hideWhenUnavailable?: boolean };

/**
 * The coming days' weather. With `hideWhenUnavailable` (the home screen) the card disappears
 * instead of showing a problem.
 */
export function WeatherCard(props: Props) {
  return <WeatherCardView state={useWeather()} {...props} />;
}

export function WeatherCardView({ state, hideWhenUnavailable = false }: Props & { state: WeatherState | undefined }) {
  if (!state) return null;

  if (state.status === 'off') {
    return (
      <InfoCard
        tone="white"
        title="Cuaca minggu ini"
        body="Izinkan lokasi untuk melihat prakiraan hujan di kota terdekatmu."
        actionLabel="Pakai lokasiku"
        onAction={openLocation}
      />
    );
  }

  if (state.status !== 'ready') {
    return hideWhenUnavailable ? null : (
      <InfoCard
        tone="white"
        title="Cuaca belum tersedia"
        body={PROBLEMS[state.status]}
        actionLabel="Atur lokasi"
        onAction={openLocation}
      />
    );
  }

  const { name, days, rainyDays } = state.forecast;

  return (
    <DataCard
      icon="cloudRain"
      source={`Healthify · ${name}`}
      highlight={`${rainyDays}/${days} hari hujan`}
      {...getWeatherInsightCopy(state.forecast)}
      footnote="Prakiraan, bisa berubah."
      mascot="look">
      <CardLink label="Buka latihan di Coping" onPress={() => router.navigate('/coping')} />
      <CardLink quiet label="Atur lokasi" onPress={openLocation} />
    </DataCard>
  );
}
