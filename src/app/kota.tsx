import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, Text } from 'react-native';

import { Button } from '@/components/Button';
import { RowCard } from '@/components/RowCard';
import { StackHeader } from '@/components/ScreenHeader';
import { layout } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Type } from '@/constants/theme';
import { CITIES, getCity, setCity } from '@/services/weatherService';

/** Picks the city of the weather card, or turns the card's data off. */
export default function CityScreen() {
  const [current, setCurrent] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      getCity()
        .then(setCurrent)
        .catch((error) => console.warn('Gagal membaca kota', error));
    }, []),
  );

  const choose = async (id: string | null) => {
    try {
      await setCity(id);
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
          ikut dikirim.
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
