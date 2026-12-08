import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView } from 'react-native';

import { Button } from '@/components/Button';
import { InfoCard } from '@/components/InfoCard';
import { HeaderAction, StackHeader } from '@/components/ScreenHeader';
import { ActionBar, CenterHero, Hero, layout, Loading, Pill } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { listNotes, type JournalNote } from '@/services/journalService';
import { formatDayMonthYear } from '@/utils/date';

const newNote = () => router.push({ pathname: '/jurnal/[id]', params: { id: 'baru' } });

export default function JournalScreen() {
  // undefined = still loading
  const [notes, setNotes] = useState<JournalNote[] | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      listNotes()
        .then((found) => active && setNotes(found))
        .catch((error) => {
          console.warn('Gagal memuat jurnal', error);
          if (active) setNotes([]);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const hasNotes = !!notes && notes.length > 0;

  return (
    <Screen>
      <StackHeader title="Jurnal" right={<HeaderAction icon="add" label="Tambah catatan" onPress={newNote} />} />
      {notes === undefined ? (
        <Loading />
      ) : (
        <>
          <ScrollView contentContainerStyle={layout.content}>
            {hasNotes ? (
              <>
                <Hero title={'Hal kecil,\nboleh diceritakan.'} mascot="write" width={112} />
                <Pill label="Hanya tersimpan di ponselmu" />
                {notes.map((note) => (
                  <InfoCard
                    key={note.id}
                    tone="white"
                    title={note.title.trim() || 'Tanpa judul'}
                    body={`${formatDayMonthYear(new Date(note.createdAt))}\n${note.body.trim()}`}
                    bodyLines={3}
                    onPress={() => router.push({ pathname: '/jurnal/[id]', params: { id: String(note.id) } })}
                  />
                ))}
              </>
            ) : (
              <>
                <CenterHero
                  mascot="write"
                  width={200}
                  title={'Halamanmu\nmasih terbuka.'}
                  body="Nggak harus panjang atau rapi. Mulai dari apa yang paling ingin kamu tulis."
                />
                <Pill label="Hanya tersimpan di ponselmu" />
              </>
            )}
          </ScrollView>
          <ActionBar>
            <Button label="Tulis catatan" onPress={newNote} />
          </ActionBar>
        </>
      )}
    </Screen>
  );
}
