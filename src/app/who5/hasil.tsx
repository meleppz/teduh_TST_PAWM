import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ProgressRing } from '@/components/charts/ProgressRing';
import { StackHeader } from '@/components/ScreenHeader';
import { Card } from '@/components/ui/Card';
import { CenterHero, layout, Loading } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Type } from '@/constants/theme';
import {
  getAssessmentById,
  getLatestAssessment,
  isLowScore,
  type Assessment,
} from '@/services/who5Service';
import { formatDayMonth } from '@/utils/date';
import { openHealing } from '@/utils/healing';

export default function Who5ResultScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  // undefined = loading, null = nothing to show
  const [assessment, setAssessment] = useState<Assessment | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    (id ? getAssessmentById(Number(id)) : getLatestAssessment())
      .then((found) => active && setAssessment(found))
      .catch((error) => {
        console.warn('Gagal memuat hasil WHO-5', error);
        if (active) setAssessment(null);
      });
    return () => {
      active = false;
    };
  }, [id]);

  return (
    <Screen sky={assessment ? (isLowScore(assessment.score) ? 'rain' : 'shine') : 'quiet'}>
      <StackHeader title="WHO-5" />
      {assessment === undefined ? (
        <Loading />
      ) : assessment === null ? (
        <View style={layout.content}>
          <CenterHero mascot="look" title="Belum ada hasil WHO-5." body="Lima pertanyaan, sekitar 2 menit." />
          <Button label="Mulai WHO-5" onPress={() => router.replace('/who5')} />
        </View>
      ) : (
        <Result assessment={assessment} />
      )}
    </Screen>
  );
}

function Result({ assessment }: { assessment: Assessment }) {
  const low = isLowScore(assessment.score);

  return (
    <ScrollView contentContainerStyle={layout.content}>
      <CenterHero
        mascot={low ? 'company' : 'cheer'}
        width={160}
        title={low ? 'Kamu layak dapat dukungan.' : 'Ada ruang untuk hal baik.'}
      />
      <Card style={styles.scoreCard}>
        <Text style={Type.soft}>{`Hasil WHO-5 · ${formatDayMonth(new Date(assessment.createdAt))}`}</Text>
        <ProgressRing value={assessment.score} max={100} accessibilityLabel={`${assessment.score} dari 100`}>
          <Text style={styles.score}>{assessment.score}</Text>
          <Text style={Type.soft}>dari 100</Text>
        </ProgressRing>
      </Card>
      <Text style={[Type.bodyLg, layout.centerText]}>
        {low
          ? 'Belakangan mungkin terasa menguras energi. Ngobrol dengan profesional bisa jadi langkah kecil yang membantu.'
          : 'Belakangan kamu cukup sering merasa nyaman dalam keseharianmu. Tetap beri ruang untuk istirahat dan hal yang kamu suka.'}
      </Text>
      <Text style={[Type.soft, layout.centerText]}>
        Skor lebih tinggi menunjukkan kesejahteraan yang kamu rasakan lebih baik. Ini bukan diagnosis.
      </Text>

      {low ? <Button label="Hubungi Healing119.id" onPress={openHealing} /> : null}
      <Button variant="outline" label="Kembali ke Beranda" onPress={() => router.replace('/')} />
      <Button variant="outline" label="Kapan bisa isi lagi?" onPress={() => router.push('/who5')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scoreCard: { padding: 20, gap: 12, alignItems: 'center' },
  score: { ...Type.stat, fontSize: 48, lineHeight: 56 },
});
