import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { InfoCard } from '@/components/InfoCard';
import { RowCard } from '@/components/RowCard';
import { useTabSpace } from '@/components/TabBar';
import { Card } from '@/components/ui/Card';
import { CenterHero, layout } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Radius, THEMES, themeName, Tones, Type, type Tone } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/services/apiClient';
import { isSyncEnabled, setSyncEnabled } from '@/services/syncService';

type Tile = { icon: IconName; tone: Tone; title: string; subtitle: string; href: Href };

const TILES: Tile[][] = [
  [
    { icon: 'note', tone: 'blueSoft', title: 'Jurnal', subtitle: 'Catatan pribadi kamu', href: '/jurnal' },
    { icon: 'notification', tone: 'yellow', title: 'Pengingat', subtitle: 'Atur jeda harianmu', href: '/pengingat' },
  ],
  [
    { icon: 'graph', tone: 'yellowSoft', title: 'Wawasan Pola', subtitle: 'Kenali ritme perasaanmu', href: '/wawasan' },
    { icon: 'settings', tone: 'blue', title: 'Privasi & Tentang', subtitle: 'Datamu tetap milikmu', href: '/privasi' },
  ],
];

export default function ProfilScreen() {
  const { status, user, token, displayName, signOut, leaveGuest, refreshUser } = useAuth();
  const signedIn = status === 'signedIn';
  const space = useTabSpace();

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
      // The email may have been verified in the browser since the profile was saved.
      void refreshUser();
      return () => {
        active = false;
      };
    }, [signedIn, refreshUser]),
  );

  const sendVerification = async () => {
    if (!token) return;
    try {
      await api.requestEmailVerification(token);
      Alert.alert('Cek emailmu', 'Tautan verifikasi dikirim ke emailmu kalau belum terverifikasi. Buka tautannya, lalu kembali ke sini.');
    } catch {
      Alert.alert('Belum berhasil', 'Tautan belum bisa dikirim. Periksa internetmu lalu coba lagi.');
    }
  };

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
    <Screen sky="morning" edges={['top']}>
      <ScrollView contentContainerStyle={[layout.content, styles.content, { paddingBottom: space }]}>
        <CenterHero
          mascot="wave"
          width={150}
          title={displayName || (signedIn ? 'Teman Teduh' : 'Tanpa akun')}
          body={signedIn ? (user?.email ?? '') : 'Datamu tersimpan di ponsel ini.'}
        />

        {signedIn && user?.emailVerified === false ? (
          <InfoCard
            tone="yellow"
            title="Emailmu belum terverifikasi"
            body="Verifikasi memastikan email ini milikmu, dan dibutuhkan agar akunmu bisa tersambung otomatis ke Healthify dan TidurKu."
            actionLabel="Kirim tautan"
            onAction={() => void sendVerification()}
          />
        ) : null}

        {TILES.map((row) => (
          <View key={row[0].title} style={layout.bento}>
            {row.map((tile) => (
              <Card
                key={tile.title}
                onPress={() => router.push(tile.href)}
                accessibilityLabel={`${tile.title}. ${tile.subtitle}`}
                style={[layout.tile, styles.tile]}>
                <View style={[styles.bubble, { backgroundColor: Tones[tile.tone] }]}>
                  <Icon name={tile.icon} />
                </View>
                <Text style={Type.subheading}>{tile.title}</Text>
                <Text style={Type.soft}>{tile.subtitle}</Text>
              </Card>
            ))}
          </View>
        ))}

        <RowCard
          icon="heart"
          tone="yellowSoft"
          title="Obat"
          subtitle="Lihat daftar obatmu dari Healthify"
          trailing="arrow-right"
          onPress={() => router.push('/obat')}
        />

        <RowCard
          icon="magic-star"
          tone="blue"
          title="Tema warna"
          subtitle={`${THEMES[themeName].label} · Ganti warna aplikasi`}
          trailing="arrow-right"
          onPress={() => router.push('/tema')}
        />

        {signedIn && backupOn !== undefined ? (
          <RowCard
            icon="lock"
            tone="blueSoft"
            title="Cadangkan ke server"
            subtitle={backupOn ? 'Aktif · Jurnal tidak ikut dikirim' : 'Nonaktif · Catatan baru hanya di ponsel'}
            role="switch"
            checked={backupOn}
            onPress={toggleBackup}
          />
        ) : null}

        {signedIn ? (
          <RowCard
            icon="lock"
            tone="blueSoft"
            title="Ganti kata sandi"
            subtitle="Ponsel lain akan diminta masuk lagi"
            trailing="arrow-right"
            onPress={() => router.push('/sandi')}
          />
        ) : null}

        {signedIn ? (
          <Button variant="outline" label="Keluar" onPress={confirmSignOut} />
        ) : (
          <Button variant="outline" label="Masuk atau daftar" onPress={() => void leaveGuest()} />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 16 },
  tile: { gap: 6 },
  bubble: {
    width: 46,
    height: 46,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
});
