import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { StackHeader } from '@/components/ScreenHeader';
import { Card } from '@/components/ui/Card';
import { layout } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Radius, THEMES, themeName, Type, type ThemeName } from '@/constants/theme';
import { chooseTheme } from '@/services/themeService';

const NAMES: ThemeName[] = ['laut', 'langit'];

/** Picks the colour theme. Only the colours change; the drawings and layout stay the same. */
export default function ThemeScreen() {
  const [busy, setBusy] = useState(false);

  const choose = async (name: ThemeName) => {
    if (busy || name === themeName) return;
    setBusy(true);
    try {
      await chooseTheme(name);
    } catch (error) {
      console.warn('Gagal mengganti tema', error);
      Alert.alert('Belum berhasil', 'Tema belum bisa diganti. Coba lagi.');
      setBusy(false);
    }
  };

  return (
    <Screen>
      <StackHeader title="Tema warna" />
      <ScrollView contentContainerStyle={layout.content}>
        <Text style={Type.bodyLg}>
          Pilih warna yang paling nyaman buatmu. Aplikasi akan dimuat ulang sebentar, catatanmu tetap aman.
        </Text>
        {NAMES.map((name) => {
          const { label, description, ramp, palette } = THEMES[name];
          const active = name === themeName;
          return (
            <Card
              key={name}
              onPress={() => void choose(name)}
              accessibilityLabel={`${label}. ${description}${active ? ' Sedang dipakai.' : ''}`}
              style={styles.card}>
              <View style={styles.swatches}>
                {[palette.primary, ramp.primary[100], ramp.secondary[300], ramp.secondary[100], palette.text].map(
                  (color) => (
                    <View key={color} style={[styles.swatch, { backgroundColor: color }]} />
                  ),
                )}
              </View>
              <Text style={Type.subheading}>{label}</Text>
              <Text style={Type.soft}>{active ? `${description} Sedang dipakai.` : description}</Text>
            </Card>
          );
        })}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 6 },
  swatches: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  swatch: { width: 30, height: 30, borderRadius: Radius.pill, borderWidth: 1, borderColor: 'rgba(0,0,0,0.12)' },
});
