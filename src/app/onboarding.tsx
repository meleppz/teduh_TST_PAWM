import { useEffect, useState } from 'react';
import { Alert, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { MoodScale } from '@/components/checkin/MoodScale';
import { Mascot } from '@/components/Mascot';
import { Card } from '@/components/ui/Card';
import { ActionBar, CenterHero, layout, Pill } from '@/components/ui/parts';
import { Screen, type Sky } from '@/components/ui/Screen';
import { Palette, Radius, Tones, Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import {
  DAILY_REMINDER_BODY,
  DEFAULT_REMINDERS,
  ensureNotificationPermission,
  formatReminderTime,
  saveReminderSettings,
} from '@/services/reminderService';

const PAGES = [
  {
    title: 'Hari ini, kamu\nngerasa apa?',
    body: 'Kenali perasaanmu di sela kuliah. Catat mood dalam kurang dari 30 detik.',
    action: 'Lanjut',
  },
  {
    title: 'Ceritamu,\npunya kamu.',
    body: 'Jurnalmu hanya ada di ponsel. Kalau punya akun, catatan mood dicadangkan ke server, dan bisa kamu matikan kapan saja.',
    action: 'Lanjut',
  },
  {
    title: 'Jeda kecil,\nberarti besar.',
    body: 'Teduh menemani kamu mengenali perasaan, bukan pengganti bantuan profesional.',
    action: 'Mulai',
  },
];

/** Each page, and the reminder offer after them, has its own sky. */
const SKIES: Sky[] = ['morning', 'calm', 'shine', 'morning'];

/** Three short introductions, then the offer of a daily reminder (Figma O1–O3 and OP). */
export default function OnboardingScreen() {
  const { finishOnboarding } = useAuth();
  // 0–2 are the introductions, PAGES.length is the reminder offer.
  const [step, setStep] = useState(0);
  const page = PAGES[step];

  // The Android back button returns to the previous page instead of closing the app.
  useEffect(() => {
    if (step === 0) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep((current) => current - 1);
      return true;
    });
    return () => subscription.remove();
  }, [step]);

  return (
    <Screen sky={SKIES[step]}>
      <View style={styles.header}>
        <Text style={Type.title}>teduh</Text>
      </View>

      {page ? (
        <>
          {/* The key starts every page at the top. */}
          <ScrollView key={step} contentContainerStyle={[layout.content, styles.content]}>
            <Steps current={step} />
            <Illustration step={step} />
            <Text accessibilityRole="header" style={[Type.hero, layout.centerText]}>
              {page.title}
            </Text>
            <Text style={[Type.bodyLg, layout.centerText]}>{page.body}</Text>
          </ScrollView>
          <ActionBar>
            <Button label={page.action} onPress={() => setStep(step + 1)} />
          </ActionBar>
        </>
      ) : (
        <ReminderOffer onDone={finishOnboarding} />
      )}
    </Screen>
  );
}

/** One short line per page, filled up to the page being read. */
function Steps({ current }: { current: number }) {
  return (
    <View
      accessible
      accessibilityLabel={`Halaman ${current + 1} dari ${PAGES.length}`}
      style={styles.steps}>
      {PAGES.map((page, index) => (
        <View key={page.title} style={[styles.step, index <= current && styles.stepDone]} />
      ))}
    </View>
  );
}

function Illustration({ step }: { step: number }) {
  if (step === 0) {
    return (
      <View style={styles.illustration}>
        <Mascot name="wave" width={200} pop />
        <MoodScale value={4} highlight />
        <Pill label="Semua perasaan boleh hadir." />
      </View>
    );
  }
  if (step === 1) {
    return (
      <View style={styles.illustration}>
        <Mascot name="lock" width={220} pop />
        <Pill label="Privat, tanpa perlu akun." />
      </View>
    );
  }
  return (
    <View style={styles.illustration}>
      <Mascot name="breathe" width={220} pop />
      <Pill label="Pelan-pelan juga boleh." />
    </View>
  );
}

function ReminderOffer({ onDone }: { onDone: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);

  const allow = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (await ensureNotificationPermission()) {
        await saveReminderSettings({ dailyEnabled: true });
      } else {
        Alert.alert(
          'Notifikasi belum diizinkan',
          'Nggak apa-apa. Kamu bisa menyalakan pengingat nanti lewat Profil.',
        );
      }
    } catch (error) {
      console.warn('Gagal menyalakan pengingat', error);
      Alert.alert('Belum tersimpan', 'Pengingat bisa dinyalakan nanti lewat Profil.');
    }
    await onDone();
  };

  return (
    <ScrollView contentContainerStyle={[layout.content, styles.content]}>
      <CenterHero
        mascot="bell"
        title={'Mau diingatkan\nuntuk jeda?'}
        body="Satu pengingat hangat tiap hari. Kamu bisa ubah atau matikan kapan saja."
      />
      {/* How the reminder will look. */}
      <Card fill={Palette.surface} style={styles.preview}>
        <View style={styles.previewIcon}>
          <Mascot name="wave" width={40} />
        </View>
        <View style={layout.flex}>
          <Text style={Type.subheading}>
            {`Pukul ${formatReminderTime(DEFAULT_REMINDERS.hour, DEFAULT_REMINDERS.minute)}`}
          </Text>
          <Text style={Type.body}>{`“${DAILY_REMINDER_BODY}”`}</Text>
        </View>
      </Card>
      <Button label="Izinkan pengingat" onPress={allow} disabled={busy} />
      <Button variant="outline" label="Nanti aja" onPress={() => void onDone()} disabled={busy} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header: { height: 64, paddingHorizontal: 24, paddingTop: 8 },
  content: { gap: 18 },
  steps: { flexDirection: 'row', gap: 8 },
  step: { flex: 1, height: 6, borderRadius: Radius.pill, backgroundColor: Palette.border },
  stepDone: { backgroundColor: Palette.primary },
  illustration: { alignSelf: 'stretch', alignItems: 'center', gap: 14, minHeight: 260, justifyContent: 'center' },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  previewIcon: {
    width: 52,
    height: 52,
    borderRadius: Radius.sm,
    backgroundColor: Tones.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
