import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ScrollView, Text } from 'react-native';

import { Button } from '@/components/Button';
import { InfoCard } from '@/components/InfoCard';
import { RowCard } from '@/components/RowCard';
import { StackHeader } from '@/components/ScreenHeader';
import { Hero, layout } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';

export default function PrivacyScreen() {
  const version = Constants.expoConfig?.version ?? '1.0';
  const { replayOnboarding } = useAuth();

  return (
    <Screen>
      <StackHeader title="Privasi & Tentang" />
      <ScrollView contentContainerStyle={layout.content}>
        <Hero title={'Ceritamu tetap\npunya kamu.'} mascot="lock" width={116} />
        <InfoCard
          tone="blue"
          title="Di mana datamu disimpan"
          body="Mood, jurnal, dan hasil WHO-5 disimpan di ponsel ini. Kalau kamu daftar atau masuk akun, “Cadangkan ke server” langsung menyala: check-in mood, hasil dan jawaban WHO-5, serta riwayat coping dikirim ke server Teduh. Kamu bisa mematikannya di Profil. Tanpa akun, tidak ada catatan yang dicadangkan. Jurnal tidak pernah dikirim. Kalau kamu menautkan TidurKu, ponsel ini mengambil data tidurmu langsung dari layanan mereka. Begitu juga daftar obat kalau kamu menautkan Healthify. Kalau kamu mengizinkan lokasi, ponsel ini menentukan kota terdekat dan hanya nama kota itu (bukan koordinatmu) yang dikirim ke server Teduh, yang memakainya untuk mengambil cuaca dari Healthify dan rata-rata tidur kota dari TidurKu. Kotamu baru dicatat di akunmu kalau kamu sendiri menyalakan “Ikut statistik kotamu”. Kalau kamu menyalakan “Masuk otomatis”, Teduh memberi Healthify atau TidurKu bukti singkat berisi emailmu dan namamu supaya kamu tidak perlu masuk lagi. Kata sandi tidak pernah dikirim, dan pilihan ini bisa dimatikan kapan saja."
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
        <Text style={layout.section}>Tentang Teduh</Text>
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
    </Screen>
  );
}
