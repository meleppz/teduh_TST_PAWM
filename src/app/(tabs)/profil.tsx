import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Mascot } from '@/components/Mascot';
import { RowCard } from '@/components/RowCard';
import { TabHeader } from '@/components/ScreenHeader';
import { HELP_BUTTON_SPACE } from '@/components/TabBar';
import { Palette, Radius, Tones, Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { isSyncEnabled, setSyncEnabled } from '@/services/syncService';

export default function ProfilScreen() {
  const { status, user, displayName, signOut, leaveGuest } = useAuth();
  const signedIn = status === 'signedIn';

  // Whether the optional backup to the server is on. Undefined while it is being read.
  const [backupOn, setBackupOn] = useState<boolean | undefined>(undefined);
  const [backupBusy, setBackupBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!signedIn) return;
      let active = true;
      isSyncEnabled()
        .then((on) => active && setBackupOn(on))
        .catch(() => active && setBackupOn(false));
      return () => {
        active = false;
      };
    }, [signedIn]),
  );

  const changeBackup = async (on: boolean) => {
    setBackupBusy(true);
    try {
      const result = await setSyncEnabled(on);
      setBackupOn(on);
      if (on && result && result.status !== 'ok') {
        Alert.alert(
          'Cadangan menyala',
          'Belum bisa terhubung ke server. Datamu tetap aman di ponsel dan akan dikirim saat kamu online.',
        );
      }
    } catch (error) {
      console.warn('Gagal mengubah cadangan', error);
      Alert.alert('Belum berhasil', 'Pengaturan cadangan belum bisa diubah. Coba lagi.');
    } finally {
      setBackupBusy(false);
    }
  };

  const toggleBackup = () => {
    if (backupOn === undefined || backupBusy) return;
    if (backupOn) {
      void changeBackup(false);
      return;
    }
    // Nothing leaves the phone before the user has read exactly what will be sent.
    Alert.alert(
      'Cadangkan ke server Teduh?',
      'Check-in mood, hasil dan jawaban WHO-5, serta riwayat coping akan dikirim ke server Teduh supaya bisa dipulihkan di ponsel lain. Jurnalmu tidak pernah dikirim.\n\nKamu bisa mematikannya kapan saja. Salinan di server baru terhapus kalau kamu menghapus akunmu.',
      [
        { text: 'Batal', style: 'cancel' },
        { text: 'Nyalakan', onPress: () => void changeBackup(true) },
      ],
    );
  };

  const confirmSignOut = () =>
    Alert.alert(
      'Keluar dari akun?',
      'Catatan, jurnal, dan hasil WHO-5 tetap tersimpan di ponsel ini dan muncul lagi saat kamu masuk dengan akun yang sama. Pengingat dimatikan.',
      [
        { text: 'Batal', style: 'cancel' },
        { text: 'Keluar', onPress: () => void signOut() },
      ],
    );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <TabHeader title="Profil" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Mascot name="hug" width={96} />
          <Text style={[Type.title, styles.center]}>
            {displayName || (signedIn ? 'Teman Teduh' : 'Tanpa akun')}
          </Text>
          <Text style={[Type.body, styles.center]}>
            {signedIn ? (user?.email ?? '') : 'Datamu tersimpan di ponsel ini.'}
          </Text>
        </View>

        <RowCard
          icon="note"
          tone="blueSoft"
          title="Jurnal"
          subtitle="Catatan pribadi kamu"
          trailing="arrow-right"
          onPress={() => router.push('/jurnal')}
        />
        <RowCard
          icon="notification"
          tone="yellow"
          title="Pengingat"
          subtitle="Atur jeda harianmu"
          trailing="arrow-right"
          onPress={() => router.push('/pengingat')}
        />
        <RowCard
          icon="graph"
          tone="yellowSoft"
          title="Wawasan Pola"
          subtitle="Kenali ritme perasaanmu"
          trailing="arrow-right"
          onPress={() => router.push('/wawasan')}
        />
        <RowCard
          icon="settings"
          tone="blue"
          title="Privasi & Tentang"
          subtitle="Datamu tetap milikmu"
          trailing="arrow-right"
          onPress={() => router.push('/privasi')}
        />

        {signedIn && backupOn !== undefined ? (
          <RowCard
            icon="lock"
            tone="blueSoft"
            title="Cadangkan ke server"
            subtitle={backupOn ? 'Aktif · Jurnal tidak ikut dikirim' : 'Nonaktif · Datamu hanya di ponsel'}
            trailing={backupOn ? 'toggle-on' : 'toggle-off'}
            role="switch"
            checked={backupOn}
            onPress={toggleBackup}
          />
        ) : null}

        {signedIn ? (
          <Button variant="outline" label="Keluar" onPress={confirmSignOut} />
        ) : (
          <Button variant="outline" label="Masuk atau daftar" onPress={() => void leaveGuest()} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Palette.background },
  content: { paddingHorizontal: 24, paddingBottom: HELP_BUTTON_SPACE + 8, gap: 16 },
  card: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 24,
    borderRadius: Radius.lg,
    backgroundColor: Tones.yellow,
  },
  center: { textAlign: 'center' },
});
