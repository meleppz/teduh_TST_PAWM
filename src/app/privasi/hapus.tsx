import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Palette, Radius, Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { ApiError, NetworkError } from '@/services/api';
import { clearAllData } from '@/services/privacyService';

/** What to tell the user when the server could not delete the account. */
function accountErrorMessage(error: unknown): string {
  if (error instanceof NetworkError) {
    return 'Menghapus akun butuh koneksi internet. Coba lagi saat kamu online. Datamu di ponsel belum dihapus.';
  }
  if (error instanceof ApiError && error.status === 401) {
    return 'Sesimu sudah habis. Keluar, masuk lagi, lalu coba hapus akun. Datamu di ponsel belum dihapus.';
  }
  return 'Akunmu belum bisa dihapus. Coba lagi sebentar lagi. Datamu di ponsel belum dihapus.';
}

/**
 * Confirmation before wiping everything on the phone (UC-13, FR-06). Someone who is signed in can
 * also delete the account on the server, which is a separate choice because it cannot be undone.
 */
export default function DeleteAllDataScreen() {
  const { status, deleteAccount } = useAuth();
  const signedIn = status === 'signedIn';
  const [deleting, setDeleting] = useState(false);

  const deleteOnPhone = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await clearAllData();
      router.replace('/privasi/terhapus');
    } catch (error) {
      console.warn('Gagal menghapus data', error);
      Alert.alert('Belum terhapus', 'Datamu belum bisa dihapus. Coba lagi sebentar lagi.');
      setDeleting(false);
    }
  };

  const deleteWithAccount = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteAccount();
      // The login is gone, so Teduh now shows the login screen by itself.
      Alert.alert('Akun dan data terhapus', 'Akun Teduh-mu dan semua datanya di ponsel ini sudah dihapus.');
    } catch (error) {
      console.warn('Gagal menghapus akun', error);
      Alert.alert('Akun belum terhapus', accountErrorMessage(error));
      setDeleting(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.card}>
        <Icon name="lock" />
        <Text accessibilityRole="header" style={Type.title}>
          Hapus semua data?
        </Text>
        <Text style={Type.bodyLg}>
          Semua check-in, jurnal, hasil WHO-5, dan riwayat coping di ponsel ini akan terhapus
          permanen. Langkah ini nggak bisa dibatalkan.
        </Text>
        {signedIn ? (
          <Text style={Type.body}>
            Akun Teduh-mu (email dan kata sandi) tersimpan di server dan nggak ikut terhapus, kecuali
            kamu memilih menghapusnya juga. Kalau kamu pernah menyalakan cadangan, salinannya di
            server juga baru terhapus bersama akunmu.
          </Text>
        ) : null}
        <Button label="Batal, tetap simpan" onPress={() => router.back()} />
        <Button
          variant="danger"
          label={signedIn ? 'Hapus data di ponsel saja' : 'Ya, hapus semuanya'}
          onPress={deleteOnPhone}
          disabled={deleting}
        />
        {signedIn ? (
          <Button
            variant="danger"
            label="Hapus data dan akunku"
            onPress={deleteWithAccount}
            disabled={deleting}
          />
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: Palette.background,
  },
  card: {
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 24,
    borderRadius: Radius.lg,
    backgroundColor: Palette.surface,
  },
});
