import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Mascot } from '@/components/Mascot';
import { ProgressBar } from '@/components/ProgressBar';
import { StackHeader } from '@/components/ScreenHeader';
import { Card } from '@/components/ui/Card';
import { layout, Pill } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Type } from '@/constants/theme';
import { WHO5_OPTIONS, WHO5_QUESTIONS } from '@/data/who5Items';
import { syncReminders } from '@/services/reminderService';
import { saveAssessment } from '@/services/who5Service';

/** The five WHO-5 questions, one per screen. Tapping an answer moves on. */
export default function Who5QuestionsScreen() {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | undefined)[]>([]);
  const [saving, setSaving] = useState(false);

  const total = WHO5_QUESTIONS.length;

  const finish = async (final: number[]) => {
    setSaving(true);
    try {
      await saveAssessment(final);
      // The next WHO-5 reminder moves 14 days ahead.
      void syncReminders();
      router.replace('/who5/hasil');
    } catch (error) {
      console.warn('Gagal menyimpan WHO-5', error);
      Alert.alert('Belum tersimpan', 'Jawabanmu belum bisa disimpan. Coba lagi sebentar lagi.');
      setSaving(false);
    }
  };

  const choose = (value: number) => {
    if (saving) return;
    const next = [...answers];
    next[index] = value;
    setAnswers(next);

    if (index < total - 1) {
      setIndex(index + 1);
    } else {
      finish(next as number[]);
    }
  };

  const goBack = () => {
    if (index > 0) setIndex(index - 1);
    else router.back();
  };

  return (
    <Screen sky="calm">
      <StackHeader title="WHO-5" onBack={goBack} right={<Pill label={`${index + 1} / ${total}`} />} />
      <ScrollView contentContainerStyle={layout.content}>
        <ProgressBar value={index + 1} max={total} accessibilityLabel={`Pertanyaan ${index + 1} dari ${total}`} />
        <Card style={styles.question}>
          <View style={layout.row}>
            <Text style={[Type.soft, layout.flex]}>Dalam 2 minggu terakhir…</Text>
            <Mascot name="company" width={64} />
          </View>
          <Text accessibilityRole="header" style={Type.heading}>
            {WHO5_QUESTIONS[index]}
          </Text>
          <Text style={Type.soft}>Pilih jawaban yang paling sesuai.</Text>
        </Card>
        <View style={styles.options}>
          {WHO5_OPTIONS.map((option) => (
            <Button
              key={option.value}
              variant="outline"
              label={`${option.value} · ${option.label}`}
              selected={answers[index] === option.value}
              disabled={saving}
              onPress={() => choose(option.value)}
            />
          ))}
        </View>
        <Text style={[Type.caption, layout.centerText]}>Jawabanmu bersifat pribadi.</Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  question: { padding: 20, gap: 10 },
  options: { gap: 8 },
});
