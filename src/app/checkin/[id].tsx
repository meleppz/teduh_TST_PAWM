import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/checkin/Chip';
import { MoodScale } from '@/components/checkin/MoodScale';
import { InfoCard } from '@/components/InfoCard';
import { StackHeader } from '@/components/ScreenHeader';
import { CenterHero, Hero, layout, Loading } from '@/components/ui/parts';
import { Screen, skyForMood } from '@/components/ui/Screen';
import { MoodColors } from '@/constants/theme';
import { MOOD_DETAIL_HEADLINES } from '@/data/labels';
import { mascotForMood } from '@/data/mascot';
import { canEditEntry, getEntryById, type MoodEntry } from '@/services/moodService';
import { formatDateId, formatTimeId } from '@/utils/date';

export default function CheckInDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // undefined = still loading, null = not found
  const [entry, setEntry] = useState<MoodEntry | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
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
    }, [id]),
  );

  return (
    <Screen sky={entry ? skyForMood(entry.mood) : 'quiet'}>
      <StackHeader title="Detail check-in" />
      {entry === undefined ? (
        <Loading />
      ) : entry === null ? (
        <View style={layout.content}>
          <CenterHero mascot="confused" title="Nggak ketemu" body="Check-in ini tidak ditemukan. Mungkin sudah dihapus." />
        </View>
      ) : (
        <Detail entry={entry} />
      )}
    </Screen>
  );
}

function Detail({ entry }: { entry: MoodEntry }) {
  const date = new Date(entry.createdAt);
  const editable = canEditEntry(entry);
  const backfilled = entry.enteredAt !== null;

  const about = [
    // A backfilled check-in has no real clock time, so it says when it was filled in instead.
    [backfilled ? '' : formatTimeId(date), entry.contexts.join(', ')].filter(Boolean).join(' · '),
    entry.energy ? `Energi ${entry.energy} dari 5` : '',
    entry.enteredAt ? `Diisi belakangan, pada ${formatDateId(new Date(entry.enteredAt))}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <ScrollView contentContainerStyle={layout.content}>
      <Hero
        overline={formatDateId(date)}
        title={MOOD_DETAIL_HEADLINES[entry.mood]}
        mascot={mascotForMood(entry.mood)}
        width={116}
      />
      <MoodScale value={entry.mood} highlight />

      {entry.emotions.length > 0 ? (
        <View style={layout.chips}>
          {entry.emotions.map((emotion) => (
            <Chip key={emotion} label={emotion} selected />
          ))}
        </View>
      ) : null}

      <InfoCard
        title={backfilled ? 'Tentang hari itu' : 'Tentang hari ini'}
        body={about}
        fill={MoodColors[entry.mood].tint}
      />

      {editable ? (
        <>
          <Button
            label="Edit check-in"
            onPress={() =>
              router.push({ pathname: '/checkin/[id]/edit', params: { id: String(entry.id) } })
            }
          />
          <Button
            variant="outline"
            label="Hapus check-in"
            onPress={() =>
              router.push({ pathname: '/checkin/[id]/hapus', params: { id: String(entry.id) } })
            }
          />
        </>
      ) : null}
    </ScrollView>
  );
}
