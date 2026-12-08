import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { MoodScale } from '@/components/checkin/MoodScale';
import { BreathingRun } from '@/components/coping/BreathingRun';
import { InfoCard } from '@/components/InfoCard';
import { MoodCloud } from '@/components/MoodCloud';
import { StackHeader } from '@/components/ScreenHeader';
import { Card } from '@/components/ui/Card';
import { ActionBar, CenterHero, Hero, layout, Pill } from '@/components/ui/parts';
import { Screen, skyForMood, type Sky } from '@/components/ui/Screen';
import { Radius, Ramp, Tones, Type } from '@/constants/theme';
import { findTechnique, type CopingTechnique } from '@/data/copingSeed';
import { MOODS, type MoodValue } from '@/data/labels';
import { mascotForMood } from '@/data/mascot';
import { recordCopingSession } from '@/services/copingService';

type Stage = 'before' | 'run' | 'paused' | 'after' | 'summary' | 'done';

const moodLabel = (value: number) => MOODS.find((m) => m.value === value)?.label ?? String(value);

export default function CopingSessionScreen() {
  const { id, emotion } = useLocalSearchParams<{ id: string; emotion?: string }>();
  const technique = findTechnique(id);
  const [stage, setStage] = useState<Stage>('before');
  const [before, setBefore] = useState<MoodValue | null>(null);
  const [after, setAfter] = useState<MoodValue | null>(null);
  const [saving, setSaving] = useState(false);

  const toCoping = useCallback(() => router.replace('/coping'), []);

  /** Leaving mid-session keeps a record that does not count towards effectiveness (UC-08). */
  const cancel = useCallback(async () => {
    if (technique && before !== null) {
      try {
        await recordCopingSession({
          techniqueId: technique.id,
          emotion: emotion ?? null,
          moodBefore: before,
          moodAfter: null,
          completed: false,
        });
      } catch (error) {
        console.warn('Gagal mencatat sesi yang dibatalkan', error);
      }
    }
    toCoping();
  }, [technique, before, emotion, toCoping]);

  const onFinishRun = useCallback(() => setStage('after'), []);
  const running = stage === 'run' || stage === 'paused';

  const saveAndSummarise = async () => {
    if (!technique || before === null || after === null || saving) return;
    setSaving(true);
    try {
      await recordCopingSession({
        techniqueId: technique.id,
        emotion: emotion ?? null,
        moodBefore: before,
        moodAfter: after,
        completed: true,
      });
      setStage('summary');
    } catch (error) {
      console.warn('Gagal menyimpan sesi', error);
      Alert.alert('Belum tersimpan', 'Sesi kamu belum bisa disimpan. Coba lagi sebentar lagi.');
    } finally {
      setSaving(false);
    }
  };

  if (!technique || technique.kind !== 'guided') {
    return (
      <Screen>
        <StackHeader title="Sesi" />
        <View style={layout.content}>
          <CenterHero mascot="confused" title="Nggak ketemu" body="Latihan ini tidak ditemukan." />
        </View>
      </Screen>
    );
  }

  // The sky follows the session: calm while practising, then the mood it ended with.
  const sky: Sky = stage === 'done' ? 'shine' : stage === 'summary' ? skyForMood(after) : 'calm';

  return (
    <Screen sky={sky}>
      <StackHeader title="Sesi" onBack={stage === 'done' ? toCoping : running ? cancel : undefined} />

      {stage === 'before' ? (
        <MoodStep
          heading="Sebelum kita mulai..."
          value={before}
          onChange={setBefore}
          actionLabel={technique.startLabel ?? 'Mulai latihan'}
          onAction={() => setStage('run')}
        />
      ) : null}

      {running ? (
        <ScrollView contentContainerStyle={layout.content}>
          {technique.breathing ? (
            <BreathingRun
              technique={{ ...technique, breathing: technique.breathing }}
              paused={stage === 'paused'}
              onPause={() => setStage('paused')}
              onResume={() => setStage('run')}
              onCancel={cancel}
              onFinish={onFinishRun}
            />
          ) : (
            <StepsRun technique={technique} onCancel={cancel} onFinish={onFinishRun} />
          )}
        </ScrollView>
      ) : null}

      {stage === 'after' ? (
        <MoodStep
          heading="Setelah jeda ini..."
          value={after}
          onChange={setAfter}
          actionLabel="Lihat ringkasan"
          onAction={saveAndSummarise}
          busy={saving}
        />
      ) : null}

      {stage === 'summary' && before !== null && after !== null ? (
        <Summary technique={technique} before={before} after={after} onDone={() => setStage('done')} />
      ) : null}

      {stage === 'done' ? (
        <>
          <ScrollView contentContainerStyle={[layout.content, styles.done]}>
            <CenterHero
              mascot="cheer"
              width={220}
              title={'Satu jeda\nuntuk dirimu.'}
              body="Sesi kamu sudah tersimpan. Kamu bisa kembali kapan pun butuh ruang bernapas."
            />
          </ScrollView>
          <ActionBar>
            <Button label="Kembali ke Coping" onPress={toCoping} />
            <Button variant="outline" label="Ke Beranda" onPress={() => router.replace('/')} />
          </ActionBar>
        </>
      ) : null}
    </Screen>
  );
}

type MoodStepProps = {
  heading: string;
  value: MoodValue | null;
  onChange: (value: MoodValue) => void;
  actionLabel: string;
  onAction: () => void;
  busy?: boolean;
};

/** "Gimana mood kamu sekarang?" before and after a session. */
function MoodStep({ heading, value, onChange, actionLabel, onAction, busy }: MoodStepProps) {
  return (
    <>
      <ScrollView contentContainerStyle={layout.content}>
        {/* Haven answers the face you pick. */}
        <Hero
          title={heading}
          subtitle="Gimana mood kamu sekarang?"
          mascot={value === null ? 'breathe' : mascotForMood(value)}
          width={116}
          pop
        />
        <MoodScale value={value} onChange={onChange} />
        <InfoCard
          tone="yellow"
          title="Nggak harus langsung lebih baik"
          body="Cukup perhatikan apa yang terasa. Semua jawaban boleh."
        />
      </ScrollView>
      <ActionBar>
        <Button label={actionLabel} onPress={onAction} disabled={value === null || busy} />
      </ActionBar>
    </>
  );
}

function Summary({
  technique,
  before,
  after,
  onDone,
}: {
  technique: CopingTechnique;
  before: MoodValue;
  after: MoodValue;
  onDone: () => void;
}) {
  const delta = after - before;
  const points = Math.abs(delta);
  const headline =
    delta > 0 ? `Mood-mu naik\n${points} poin` : delta < 0 ? `Mood-mu turun\n${points} poin` : 'Mood-mu\ntetap sama';
  const closing =
    delta < 0
      ? 'Nggak apa-apa kalau belum terasa lebih ringan. Kamu sudah memberi ruang buat diri sendiri.'
      : 'Makasih sudah memberi ruang buat diri sendiri. Perubahan kecil juga berarti.';

  return (
    <>
      <ScrollView contentContainerStyle={layout.content}>
        <CenterHero mascot={delta >= 0 ? 'shining' : 'hug'} width={160} title={headline} />
        <Card style={styles.change}>
          <View style={styles.changeRow}>
            <Moment label="Sebelum" mood={before} />
            <Text style={Type.stat}>→</Text>
            <Moment label="Sesudah" mood={after} />
          </View>
          <Pill label={`Latihan ${technique.name.toLowerCase()} · ${technique.minutes} menit`} />
        </Card>
        <Text style={[Type.bodyLg, layout.centerText]}>{closing}</Text>
      </ScrollView>
      <ActionBar>
        <Button label="Selesai" onPress={onDone} />
      </ActionBar>
    </>
  );
}

/** One side of "before and after". */
function Moment({ label, mood }: { label: string; mood: MoodValue }) {
  return (
    <View style={styles.moment} accessible accessibilityLabel={`${label}: ${moodLabel(mood)}, ${mood} dari 5`}>
      <MoodCloud mood={mood} width={72} />
      <Text style={Type.bodyBold}>{moodLabel(mood)}</Text>
      <Text style={Type.soft}>{label}</Text>
    </View>
  );
}

/** A quiet word from Haven for where you are in the steps. */
function cheerOn(index: number, total: number) {
  if (index === 0) return 'Pelan-pelan aja. Aku temani.';
  if (index >= total - 1) return 'Tinggal yang satu ini.';
  return index % 2 ? 'Bagus. Ambil waktumu.' : 'Kamu sudah sejauh ini.';
}

/** Untimed, one-step-at-a-time version for techniques without a breathing guide. */
function StepsRun({
  technique,
  onCancel,
  onFinish,
}: {
  technique: CopingTechnique;
  onCancel: () => void;
  onFinish: () => void;
}) {
  const steps = technique.steps ?? [];
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const last = index >= steps.length - 1;

  if (!step) {
    return <Button label="Lanjut" onPress={onFinish} />;
  }

  return (
    <>
      <View style={styles.segments} accessible accessibilityLabel={`Langkah ${index + 1} dari ${steps.length}`}>
        {steps.map((item, i) => (
          <View key={item.title} style={[styles.segment, i <= index && styles.segmentOn]} />
        ))}
      </View>
      <Pill label={`${technique.name} · langkah ${index + 1} dari ${steps.length}`} />
      <CenterHero mascot="company" width={150} title={step.title} body={cheerOn(index, steps.length)} react={index} />
      <Card fill={Tones.yellowSoft} style={styles.stepCard}>
        <Text style={[Type.subheading, layout.centerText]}>{step.text}</Text>
      </Card>
      <Button label={last ? 'Selesai latihan' : 'Lanjut'} onPress={() => (last ? onFinish() : setIndex(index + 1))} />
      <Button variant="outline" label="Batalkan sesi" onPress={onCancel} />
    </>
  );
}

const styles = StyleSheet.create({
  done: { flexGrow: 1, justifyContent: 'center' },
  change: { padding: 18, gap: 14 },
  changeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  moment: { alignItems: 'center', gap: 4 },
  segments: { flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 8, borderRadius: Radius.pill, backgroundColor: Ramp.primary[100] },
  segmentOn: { backgroundColor: Ramp.primary[500] },
  stepCard: { paddingVertical: 28 },
});
