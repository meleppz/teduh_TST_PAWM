import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { InfoCard } from '@/components/InfoCard';
import { RowCard } from '@/components/RowCard';
import { StackHeader } from '@/components/ScreenHeader';
import { Palette, Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';

export default function PrivacyScreen() {
  const version = Constants.expoConfig?.version ?? '1.0';
  const { replayOnboarding } = useAuth();

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <StackHeader title="Privasi & Tentang" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={Type.title}>
          {'Ceritamu tetap\npunya kamu.'}
        </Text>
        <Icon name="lock" />
        <InfoCard
          tone="blue"
          title="Tersimpan di ponselmu"
          body="Mood, jurnal, dan hasil WHO-5 disimpan di ponsel ini. Tidak ada yang dikirim ke server Teduh kecuali kamu menyalakan “Cadangkan ke server” di Profil. Jurnal tidak pernah dikirim."
        />
        <InfoCard
          tone="yellow"
          title="Fitur cerita memakai AI"
          body="Kalau kamu memakai &quot;Mau cerita sedikit?&quot;, teksnya dikirim ke server Teduh lalu ke Google Gemini. Teduh tidak menyimpannya, tetapi Google bisa memakai dan meninjaunya."
        />
        <InfoCard
          tone="yellowSoft"
          title="Kamu yang pegang kendali"
          body="Kamu bisa menghapus seluruh data kapan saja. Menghapus aplikasi juga bisa menghapus catatanmu."
        />
        <RowCard
          icon="lock"
          tone="blueSoft"
          title="Bagikan ke aplikasi lain"
          subtitle="Atur siapa yang boleh melihat ringkasanmu"
          trailing="arrow-right"
          onPress={() => router.push('/privasi/bagikan')}
        />
        <Text style={Type.subheading}>Tentang Teduh</Text>
        <Text style={Type.bodyLg}>
          Teman refleksi untuk keseharian mahasiswa. Teduh bukan pengganti bantuan profesional.
        </Text>
        <Text style={Type.caption}>{`Teduh · Versi ${version}`}</Text>
        <Button variant="danger" label="Hapus semua data" onPress={() => router.push('/privasi/hapus')} />
        {/* Only in development builds, to look at the introduction again. Not in the APK. */}
        {__DEV__ ? (
          <Button variant="outline" label="Lihat onboarding (mode dev)" onPress={replayOnboarding} />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Palette.background },
  content: { paddingHorizontal: 24, paddingBottom: 24, gap: 16 },
});
