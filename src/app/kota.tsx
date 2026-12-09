import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, Text } from 'react-native';

import { Button } from '@/components/Button';
import { RowCard } from '@/components/RowCard';
import { StackHeader } from '@/components/ScreenHeader';
import { layout } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/services/apiClient';
import { CITIES, getCity, setCity } from '@/services/weatherService';

/** Picks the city of the weather card, or turns the card's data off. */
export default function CityScreen() {
  const { token } = useAuth();
  const [current, setCurrent] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      getCity()
        .then(setCurrent)
        .catch((error) => console.warn('Gagal membaca kota', error));
    }, []),
  );

  /** Someone who counts in a city's statistics moves along when they pick another city. */
  const followStatistics = async (id: string) => {
    if (!token) return;
    try {
      const { city } = await api.myCity(token);
      if (city && city !== id) await api.setMyCity(token, id);
    } catch (error) {
      // Offline or an old server: the weather choice itself still counts.
      console.warn('Kota statistik belum ikut berganti', error);
    }
  };

  const choose = async (id: string | null) => {
    try {
      await setCity(id);
      if (id) await followStatistics(id);
      router.back();
    } catch (error) {
      console.warn('Gagal menyimpan kota', error);
      Alert.alert('Belum berhasil', 'Pilihan kota belum bisa disimpan. Coba lagi.');
    }
  };

  return (
    <Screen>
      <StackHeader title="Pilih kota" />
      <ScrollView contentContainerStyle={layout.content}>
        <Text style={Type.bodyLg}>
          Nama kota dikirim ke server Teduh untuk mengambil prakiraan cuaca dari Healthify. Data dirimu tidak
          ikut dikirim. Kalau kamu ikut statistik kota (di Privasi), kota di statistik itu ikut berganti.
        </Text>
        {current ? <Button variant="outline" label="Matikan cuaca" onPress={() => void choose(null)} /> : null}
        {CITIES.map((city) => (
          <RowCard
            key={city.id}
            icon={city.id === current ? 'tick-circle' : 'home'}
            tone="blueSoft"
            title={city.name}
            subtitle={city.id === current ? 'Dipilih' : 'Pilih kota ini'}
            onPress={() => void choose(city.id)}
          />
        ))}
      </ScrollView>
    </Screen>
  );
}
