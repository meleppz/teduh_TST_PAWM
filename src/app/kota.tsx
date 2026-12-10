import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, ScrollView, Text } from 'react-native';

import { Button } from '@/components/Button';
import { InfoCard } from '@/components/InfoCard';
import { StackHeader } from '@/components/ScreenHeader';
import { layout } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { CITIES, disableWeather, enableLocation, followStatisticsCity, locate, type Place } from '@/services/weatherService';

function describe(place: Place): { title: string; body: string } {
  switch (place.status) {
    case 'city': {
      const name = CITIES.find((city) => city.id === place.city)?.name ?? place.city;
      return { title: name, body: 'Kota terdekat dari lokasimu.' };
    }
    case 'outside':
      return { title: 'Di luar jangkauan', body: 'Belum ada data untuk daerahmu. Teduh baru mencakup 15 kota.' };
    case 'unknown':
      return { title: 'Lokasi belum terbaca', body: 'Pastikan GPS atau layanan lokasi menyala, lalu coba lagi.' };
    case 'off':
      return { title: 'Lokasi belum dipakai', body: 'Cuaca dan rata-rata tidur kota belum ditampilkan.' };
  }
}

/** Where the weather card and the city numbers come from: the phone's location. */
export default function LocationScreen() {
  const { token } = useAuth();
  const [place, setPlace] = useState<Place | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const found = await locate();
    setPlace(found);
    if (token && found.status === 'city') void followStatisticsCity(token, found.city);
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      refresh().catch((error) => console.warn('Gagal membaca lokasi', error));
    }, [refresh]),
  );

  const allow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { granted, canAskAgain } = await enableLocation();
      if (granted) {
        await refresh();
      } else if (!canAskAgain) {
        Alert.alert('Izin lokasi dimatikan', 'Nyalakan izin lokasi untuk Teduh di pengaturan ponselmu.', [
          { text: 'Batal', style: 'cancel' },
          { text: 'Buka pengaturan', onPress: () => void Linking.openSettings() },
        ]);
      }
    } catch (error) {
      console.warn('Gagal memakai lokasi', error);
      Alert.alert('Belum berhasil', 'Lokasi belum bisa dipakai. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    await disableWeather();
    router.back();
  };

  return (
    <Screen>
      <StackHeader title="Lokasi" />
      <ScrollView contentContainerStyle={layout.content}>
        <Text style={Type.bodyLg}>
          Teduh mencari kota terdekat dari lokasimu. Hitungannya di ponsel ini: yang dikirim ke server Teduh
          hanya nama kota, bukan koordinatmu. Kalau kamu ikut statistik kota (di Privasi), kota di statistik
          itu ikut berganti.
        </Text>
        {place ? <InfoCard tone="blueSoft" {...describe(place)} /> : null}
        {place?.status === 'off' ? (
          <Button label="Izinkan lokasi" onPress={() => void allow()} disabled={busy} />
        ) : place ? (
          <>
            <Button label="Perbarui lokasi" onPress={() => void refresh()} />
            <Button variant="outline" label="Matikan cuaca" onPress={() => void turnOff()} />
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
