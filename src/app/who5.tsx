import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { InfoCard } from '@/components/InfoCard';
import { ProgressBar } from '@/components/ProgressBar';
import { StackHeader } from '@/components/ScreenHeader';
import { Card } from '@/components/ui/Card';
import { ActionBar, CenterHero, layout, Loading } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Type } from '@/constants/theme';
import {
  daysUntilNext,
  getLatestAssessment,
  nextAvailableAt,
  WHO5_INTERVAL_DAYS,
  type Assessment,
} from '@/services/who5Service';
import { formatDayMonth } from '@/utils/date';

type Gate = { loading: true } | { loading: false; latest: Assessment | null; daysLeft: number };

/** Entry of WHO-5: the introduction when it is open, the waiting screen when it is not. */
export default function Who5GateScreen() {
  const [gate, setGate] = useState<Gate>({ loading: true });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getLatestAssessment()
        .then((latest) => {
          if (active) setGate({ loading: false, latest, daysLeft: latest ? daysUntilNext(latest) : 0 });
        })
        .catch((error) => {
          console.warn('Gagal memuat WHO-5', error);
          if (active) setGate({ loading: false, latest: null, daysLeft: 0 });
        });
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <Screen>
      <StackHeader title="WHO-5" />
      {gate.loading ? (
        <Loading />
      ) : gate.latest && gate.daysLeft > 0 ? (
        <Locked latest={gate.latest} daysLeft={gate.daysLeft} />
      ) : (
        <Intro />
      )}
    </Screen>
  );
}

function Intro() {
  return (
    <>
      <ScrollView contentContainerStyle={layout.content}>
        <CenterHero
          mascot="wave"
          width={170}
          title={'Dua minggu ini,\ngimana kabarmu?'}
          body="WHO-5 berisi 5 pertanyaan singkat tentang keseharianmu dalam 2 minggu terakhir."
        />
        <InfoCard
          tone="yellow"
          title="Sekitar 2 menit"
          body="Bisa diisi setiap 14 hari. Nggak ada jawaban benar atau salah."
        />
        <Text style={[Type.soft, layout.centerText]}>
          Hasilnya membantu kamu berefleksi, bukan pengganti penilaian profesional.
        </Text>
      </ScrollView>
      <ActionBar>
        <Button label="Mulai WHO-5" onPress={() => router.push('/who5/isi')} />
      </ActionBar>
    </>
  );
}

function Locked({ latest, daysLeft }: { latest: Assessment; daysLeft: number }) {
  const filledDays = WHO5_INTERVAL_DAYS - daysLeft;

  return (
    <ScrollView contentContainerStyle={layout.content}>
      <CenterHero
        mascot="sleep"
        width={170}
        title={`Sampai ketemu\n${daysLeft} hari lagi.`}
        body={`Terakhir diisi ${formatDayMonth(new Date(latest.createdAt))}. WHO-5 berikutnya terbuka ${formatDayMonth(nextAvailableAt(latest))}.`}
      />
      <Card style={styles.wait}>
        <Text style={Type.soft}>{`${filledDays} dari ${WHO5_INTERVAL_DAYS} hari`}</Text>
        <ProgressBar
          value={filledDays}
          max={WHO5_INTERVAL_DAYS}
          accessibilityLabel={`${filledDays} dari ${WHO5_INTERVAL_DAYS} hari`}
        />
      </Card>
      <InfoCard title="Nggak perlu buru-buru" body="Sambil menunggu, kamu tetap bisa mencatat mood harian." />
      <Button label="Lihat hasil terakhir" onPress={() => router.push('/who5/hasil')} />
      <Button variant="outline" label="Kembali ke Beranda" onPress={() => router.replace('/')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wait: { padding: 18, gap: 10 },
});
