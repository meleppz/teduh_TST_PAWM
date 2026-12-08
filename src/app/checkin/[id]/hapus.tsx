import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';

import { Button } from '@/components/Button';
import { ConfirmScreen } from '@/components/ui/ConfirmScreen';
import { layout } from '@/components/ui/parts';
import { Type } from '@/constants/theme';
import { deleteMoodEntry, getEntryById, type MoodEntry } from '@/services/moodService';
import { formatDateId, formatTimeId } from '@/utils/date';

export default function DeleteCheckInScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [entry, setEntry] = useState<MoodEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    getEntryById(Number(id))
      .then((found) => active && setEntry(found))
      .catch((error) => console.warn('Gagal memuat check-in', error));
    return () => {
      active = false;
    };
  }, [id]);

  const onDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteMoodEntry(Number(id));
      // Back to the Riwayat tab; the detail screen of the deleted entry is dropped.
      router.dismissTo('/riwayat');
    } catch (error) {
      console.warn('Gagal menghapus check-in', error);
      Alert.alert('Belum terhapus', 'Check-in ini belum bisa dihapus. Coba lagi sebentar lagi.');
      setDeleting(false);
    }
  };

  // A backfilled check-in is named by its day, the others by their time today.
  const which = !entry
    ? 'ini'
    : entry.enteredAt
      ? `untuk ${formatDateId(new Date(entry.createdAt))}`
      : `hari ini pukul ${formatTimeId(new Date(entry.createdAt))}`;

  return (
    <ConfirmScreen mascot="sad" title="Hapus check-in ini?">
      <Text style={[Type.bodyLg, layout.centerText]}>
        {`Catatan ${which} akan terhapus dari ponselmu. Kamu nggak bisa mengembalikannya.`}
      </Text>
      <Button label="Tetap simpan" onPress={() => router.back()} />
      <Button variant="danger" label="Ya, hapus check-in" onPress={onDelete} disabled={deleting} />
    </ConfirmScreen>
  );
}
