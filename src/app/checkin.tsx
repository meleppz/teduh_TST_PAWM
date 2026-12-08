import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { ChipGroup } from '@/components/checkin/ChipGroup';
import { EnergyPicker } from '@/components/checkin/EnergyPicker';
import { MoodScale } from '@/components/checkin/MoodScale';
import { InfoCard } from '@/components/InfoCard';
import { MoodCloud } from '@/components/MoodCloud';
import { StackHeader } from '@/components/ScreenHeader';
import { Card } from '@/components/ui/Card';
import { ActionBar, CenterHero, layout } from '@/components/ui/parts';
import { Screen, skyForMood } from '@/components/ui/Screen';
import { Palette, Type } from '@/constants/theme';
import { CONTEXTS, EMOTIONS, MOOD_HEADLINES, type MoodValue } from '@/data/labels';
import { mascotForMood } from '@/data/mascot';
import { addMoodEntry } from '@/services/moodService';
import { formatDateId, localDay, parseDay } from '@/utils/date';

/** What Haven says back to the chosen mood. */
const REPLIES: Record<MoodValue, { title: string; body: string }> = {
  1: { title: 'Lagi berat banget, ya.', body: 'Pelan-pelan aja. Aku di sini.' },
  2: { title: 'Lagi agak mendung, ya.', body: 'Nggak apa-apa. Aku temani.' },
  3: { title: 'Hari yang biasa juga boleh.', body: 'Nggak semua hari harus istimewa.' },
  4: { title: 'Senang dengarnya.', body: 'Ada hal baik yang lagi terasa.' },
  5: { title: 'Cerah banget hari ini!', body: 'Nikmati, kamu layak merasakannya.' },
};

type Saved = { mood: MoodValue; emotions: string[]; contexts: string[] };

export default function CheckInScreen() {
  // `day` is set when filling in a missed day; without it the check-in is for today.
  const { day } = useLocalSearchParams<{ day?: string }>();
  const pastDay = day && day !== localDay() ? formatDateId(parseDay(day)) : null;

  const [mood, setMood] = useState<MoodValue | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [emotions, setEmotions] = useState<string[]>([]);
  const [contexts, setContexts] = useState<string[]>([]);
  const [showError, setShowError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);

  const onSave = async () => {
    if (mood === null) {
      setShowError(true);
      return;
    }
    if (saving) return;
    setSaving(true);
    try {
      await addMoodEntry({ mood, energy, emotions, contexts }, new Date(), day);
      setSaved({ mood, emotions, contexts });
    } catch (error) {
      console.warn('Gagal menyimpan check-in', error);
      Alert.alert('Belum tersimpan', 'Check-in kamu belum bisa disimpan. Coba lagi sebentar lagi.');
    } finally {
      setSaving(false);
    }
  };

  if (saved) {
    return <SavedView saved={saved} pastDay={pastDay} />;
  }

  const reply = mood ? REPLIES[mood] : null;

  return (
    <Screen sky={skyForMood(mood)}>
      <StackHeader title="Check-in" />
      <ScrollView contentContainerStyle={layout.content} keyboardShouldPersistTaps="handled">
        {pastDay ? <Text style={[Type.bodyBold, layout.centerText]}>{`Mengisi untuk ${pastDay}`}</Text> : null}
        {/* The mascot and the sky answer your choice. */}
        <CenterHero
          mascot={mood ? mascotForMood(mood) : 'wave'}
          width={170}
          title={reply?.title ?? (pastDay ? 'Gimana perasaanmu waktu itu?' : 'Gimana perasaanmu?')}
          body={reply?.body ?? 'Nggak ada jawaban yang salah.'}
        />

        <MoodScale
          value={mood}
          onChange={(value) => {
            setMood(value);
            setShowError(false);
          }}
        />
        {showError ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            Pilih mood dulu, ya, sebelum menyimpan.
          </Text>
        ) : null}

        <EnergyPicker value={energy} onChange={setEnergy} />

        <Card style={styles.group}>
          <Text style={Type.subheading}>Yang terasa</Text>
          <Text style={Type.soft}>Boleh lebih dari satu.</Text>
          <ChipGroup options={EMOTIONS} selected={emotions} onChange={setEmotions} />
        </Card>

        <Card style={styles.group}>
          <Text style={Type.subheading}>Lagi tentang apa?</Text>
          <Text style={Type.soft}>Opsional.</Text>
          <ChipGroup options={CONTEXTS} selected={contexts} onChange={setContexts} />
        </Card>
      </ScrollView>

      <ActionBar>
        <Button label="Simpan" onPress={onSave} />
      </ActionBar>
    </Screen>
  );
}

function SavedView({ saved, pastDay }: { saved: Saved; pastDay: string | null }) {
  const { mood, emotions, contexts } = saved;
  const low = mood <= 2;
  const detail = [...emotions, ...contexts].join(', ');

  return (
    <Screen sky={low ? 'rain' : 'shine'}>
      <ScrollView contentContainerStyle={[layout.content, styles.saved]}>
        <CenterHero
          mascot={mood >= 4 ? 'cheer' : 'company'}
          width={230}
          title={pastDay ? 'Makasih sudah\nmelengkapinya.' : 'Makasih sudah\ncerita hari ini.'}
          body={
            pastDay
              ? `Check-in untuk ${pastDay} tersimpan. Hari ini kamu masih bisa mengubahnya.`
              : 'Tersimpan di ponselmu. Apa pun yang kamu rasakan, itu boleh.'
          }
        />
        <InfoCard
          tone="white"
          title={MOOD_HEADLINES[mood]}
          body={detail || 'Tercatat tanpa keterangan tambahan.'}
          art={<MoodCloud mood={mood} width={56} />}
        />
        {low ? (
          <InfoCard
            tone="yellow"
            title="Mau coba teknik coping?"
            body="Ambil jeda sebentar. Coba satu latihan yang terasa nyaman."
            actionLabel="Lihat teknik coping"
            onAction={() => router.replace('/coping')}
          />
        ) : (
          <InfoCard
            tone="white"
            title="Simpan momennya"
            body="Apa yang kamu ingat dari hari ini?"
            actionLabel="Tulis satu kalimat"
            onAction={() => router.replace({ pathname: '/jurnal/[id]', params: { id: 'baru' } })}
          />
        )}
      </ScrollView>
      <ActionBar>
        <Button
          label={pastDay ? 'Kembali' : 'Kembali ke Beranda'}
          onPress={() => (pastDay ? router.back() : router.replace('/'))}
        />
      </ActionBar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { padding: 18, gap: 10 },
  error: { ...Type.bodyBold, color: Palette.error, textAlign: 'center' },
  saved: { paddingTop: 24 },
});
