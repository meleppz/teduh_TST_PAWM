import { router } from 'expo-router';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Mascot } from '@/components/Mascot';
import { RowCard } from '@/components/RowCard';
import { TabHeader } from '@/components/ScreenHeader';
import { Palette, Radius, Tones, Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';

export default function ProfilScreen() {
  const { status, user, displayName, signOut, leaveGuest } = useAuth();
  const signedIn = status === 'signedIn';

  const confirmSignOut = () =>
    Alert.alert(
      'Keluar dari akun?',
      'Catatan, jurnal, dan hasil WHO-5 di ponsel ini tetap tersimpan. Pengingat dimatikan.',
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
  content: { paddingHorizontal: 24, paddingBottom: 24, gap: 16 },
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
