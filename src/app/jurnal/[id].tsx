import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { Mascot } from '@/components/Mascot';
import { StackHeader } from '@/components/ScreenHeader';
import { Card } from '@/components/ui/Card';
import { ActionBar, CenterHero, layout, Loading, Pill } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Palette, Type } from '@/constants/theme';
import { createNote, deleteNote, getNote, updateNote } from '@/services/journalService';
import { formatFullDate, formatTimeId } from '@/utils/date';

const PLACEHOLDER = `${Palette.text}80`;
const AUTOSAVE_DELAY_MS = 700;

function encouragement(text: string) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  if (words === 0) return 'Nulis apa aja boleh.';
  if (words < 25) return 'Awal yang bagus.';
  return 'Lanjutkan, aku temani.';
}

/** Writing screen. A note is created on the first keystroke and saved as you type. */
export default function JournalEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'baru';

  const [loaded, setLoaded] = useState(isNew);
  const [missing, setMissing] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [createdAt, setCreatedAt] = useState(() => new Date());

  const noteId = useRef<number | null>(isNew ? null : Number(id));
  // Once deleted, the saving on exit must not bring the note back.
  const deleted = useRef(false);
  // Always holds the latest text, so saving on exit never uses stale values.
  const latest = useRef({ title, body, dirty });
  useEffect(() => {
    latest.current = { title, body, dirty };
  });

  useEffect(() => {
    if (isNew) return;
    let active = true;
    getNote(Number(id))
      .then((note) => {
        if (!active) return;
        if (!note) {
          setMissing(true);
        } else {
          setTitle(note.title);
          setBody(note.body);
          setCreatedAt(new Date(note.createdAt));
        }
        setLoaded(true);
      })
      .catch((error) => {
        console.warn('Gagal memuat catatan', error);
        if (active) setMissing(true);
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [id, isNew]);

  /** Writes the current text. An empty new note is not stored. */
  const persist = useCallback(async () => {
    const { title: t, body: b, dirty: isDirty } = latest.current;
    if (!isDirty || deleted.current) return;
    if (noteId.current === null && !t.trim() && !b.trim()) {
      setDirty(false);
      return;
    }
    try {
      if (noteId.current === null) {
        const created = await createNote({ title: t, body: b });
        noteId.current = created.id;
      } else {
        await updateNote(noteId.current, { title: t, body: b });
      }
      setSavedAt(new Date());
      setDirty(false);
    } catch (error) {
      console.warn('Gagal menyimpan catatan', error);
    }
  }, []);

  useEffect(() => {
    if (!loaded || !dirty) return;
    const timer = setTimeout(persist, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [title, body, dirty, loaded, persist]);

  // Leaving by any route (including the Android back button) still keeps the last words.
  useEffect(() => () => void persist(), [persist]);

  const finish = async () => {
    await persist();
    router.back();
  };

  const remove = async () => {
    deleted.current = true;
    try {
      if (noteId.current !== null) await deleteNote(noteId.current);
      router.back();
    } catch (error) {
      deleted.current = false;
      console.warn('Gagal menghapus catatan', error);
      Alert.alert('Belum terhapus', 'Catatan belum bisa dihapus. Coba lagi.');
    }
  };

  const confirmRemove = () =>
    Alert.alert('Hapus catatan ini?', 'Catatan yang dihapus tidak bisa dikembalikan.', [
      { text: 'Batal', style: 'cancel' },
      { text: 'Hapus', style: 'destructive', onPress: () => void remove() },
    ]);

  // A new note can only be deleted once it has been stored.
  const stored = !isNew || savedAt !== null;

  const status = dirty
    ? 'Menyimpan…'
    : savedAt
      ? `Tersimpan otomatis · ${formatTimeId(savedAt)}`
      : isNew
        ? 'Catatan baru'
        : 'Belum ada perubahan';

  return (
    <Screen>
      <StackHeader title="Jurnal" onBack={finish} />
      {!loaded ? (
        <Loading />
      ) : missing ? (
        <View style={layout.content}>
          <CenterHero mascot="confused" title="Nggak ketemu" body="Catatan ini tidak ditemukan." />
        </View>
      ) : (
        <KeyboardAvoidingView style={layout.flex} behavior="padding">
          <ScrollView contentContainerStyle={layout.content} keyboardShouldPersistTaps="handled">
            {/* Haven writes along while you type. */}
            <View style={styles.companion}>
              <Mascot name="write" width={84} busy={dirty} />
              <View style={styles.companionText}>
                <Text style={Type.bodyBold}>{encouragement(body)}</Text>
                <View style={layout.row} accessibilityLiveRegion="polite">
                  <Pill label={status} />
                </View>
              </View>
            </View>
            {/* The note is a sheet of paper on the sky. */}
            <Card fill={Palette.surface} style={styles.paper}>
              <TextInput
                value={title}
                onChangeText={(text) => {
                  setTitle(text);
                  setDirty(true);
                }}
                placeholder="Judul"
                placeholderTextColor={PLACEHOLDER}
                accessibilityLabel="Judul catatan"
                style={[Type.title, styles.titleInput]}
              />
              <Text style={Type.soft}>{formatFullDate(createdAt)}</Text>
              <TextInput
                value={body}
                onChangeText={(text) => {
                  setBody(text);
                  setDirty(true);
                }}
                placeholder="Mulai dari apa yang paling ingin kamu tulis…"
                placeholderTextColor={PLACEHOLDER}
                accessibilityLabel="Isi catatan"
                multiline
                textAlignVertical="top"
                style={[Type.bodyLg, styles.bodyInput]}
              />
            </Card>
            {stored ? (
              <Pressable accessibilityRole="button" onPress={confirmRemove} style={styles.delete}>
                <Text style={[Type.bodyBold, styles.deleteLabel]}>Hapus catatan</Text>
              </Pressable>
            ) : null}
          </ScrollView>
          <ActionBar>
            <Button label="Selesai" onPress={finish} />
          </ActionBar>
        </KeyboardAvoidingView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  companion: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  companionText: { flex: 1, gap: 6 },
  paper: { padding: 20, gap: 12 },
  // Inputs have no box in the design: they read like plain text.
  titleInput: { padding: 0 },
  bodyInput: { padding: 0, minHeight: 260 },
  delete: { alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  deleteLabel: { color: Palette.danger },
});
