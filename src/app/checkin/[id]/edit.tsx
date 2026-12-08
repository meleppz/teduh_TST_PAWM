import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ChipGroup } from '@/components/checkin/ChipGroup';
import { EnergyPicker } from '@/components/checkin/EnergyPicker';
import { MoodScale } from '@/components/checkin/MoodScale';
import { StackHeader } from '@/components/ScreenHeader';
import { Card } from '@/components/ui/Card';
import { ActionBar, CenterHero, Hero, layout, Loading } from '@/components/ui/parts';
import { Screen, skyForMood } from '@/components/ui/Screen';
import { Type } from '@/constants/theme';
import { CONTEXTS, EMOTIONS, type MoodValue } from '@/data/labels';
import { mascotForMood } from '@/data/mascot';
import { getEntryById, updateMoodEntry, type MoodEntry } from '@/services/moodService';
import { formatDateId, formatTimeId } from '@/utils/date';

export default function EditCheckInScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [entry, setEntry] = useState<MoodEntry | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    getEntryById(Number(id))
      .then((found) => active && setEntry(found))
      .catch((error) => {
        console.warn('Gagal memuat check-in', error);
        if (active) setEntry(null);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (entry) return <EditForm entry={entry} />;

  return (
    <Screen>
      <StackHeader title="Edit check-in" />
      {entry === undefined ? (
        <Loading />
      ) : (
        <View style={layout.content}>
          <CenterHero mascot="confused" title="Nggak ketemu" body="Check-in ini tidak ditemukan. Mungkin sudah dihapus." />
        </View>
      )}
    </Screen>
  );
}

function EditForm({ entry }: { entry: MoodEntry }) {
  const [mood, setMood] = useState<MoodValue>(entry.mood);
  const [energy, setEnergy] = useState<number | null>(entry.energy);
  const [emotions, setEmotions] = useState<string[]>(entry.emotions);
  const [contexts, setContexts] = useState<string[]>(entry.contexts);
  const [saving, setSaving] = useState(false);

  const date = new Date(entry.createdAt);

  const onSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await updateMoodEntry(entry.id, { mood, energy, emotions, contexts });
      router.back();
    } catch (error) {
      console.warn('Gagal menyimpan perubahan', error);
      Alert.alert('Belum tersimpan', 'Perubahan kamu belum bisa disimpan. Coba lagi sebentar lagi.');
      setSaving(false);
    }
  };

  return (
    <Screen sky={skyForMood(mood)}>
      <StackHeader title="Edit check-in" />
      <ScrollView contentContainerStyle={layout.content} keyboardShouldPersistTaps="handled">
        <Hero
          overline={`${formatDateId(date)} · ${entry.enteredAt ? 'diisi belakangan' : formatTimeId(date)}`}
          title={entry.enteredAt ? 'Ubah cerita hari itu' : 'Ubah cerita hari ini'}
          mascot={mascotForMood(mood)}
          width={104}
          pop
        />

        <MoodScale value={mood} onChange={setMood} />
        <EnergyPicker value={energy} onChange={setEnergy} />

        <Card style={styles.group}>
          <Text style={Type.subheading}>Emosi</Text>
          <ChipGroup options={EMOTIONS} selected={emotions} onChange={setEmotions} />
        </Card>
        <Card style={styles.group}>
          <Text style={Type.subheading}>Konteks</Text>
          <ChipGroup options={CONTEXTS} selected={contexts} onChange={setContexts} />
        </Card>
      </ScrollView>

      <ActionBar>
        <Button label="Simpan perubahan" onPress={onSave} disabled={saving} />
      </ActionBar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { padding: 18, gap: 10 },
});
