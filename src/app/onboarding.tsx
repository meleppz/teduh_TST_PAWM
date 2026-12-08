import { useEffect, useState } from 'react';
import { Alert, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { MoodScale } from '@/components/checkin/MoodScale';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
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
    body: 'Data tersimpan di ponselmu. Kamu yang memilih apa yang dicatat dan kapan ingin menghapusnya.',
    action: 'Lanjut',
  },
  {
    title: 'Jeda kecil,\nberarti besar.',
    body: 'Teduh menemani kamu mengenali perasaan, bukan pengganti bantuan profesional.',
    action: 'Mulai',
  },
];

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
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={Type.title}>teduh</Text>
      </View>

      {page ? (
        <>
          {/* The key starts every page at the top. */}
          <ScrollView key={step} contentContainerStyle={styles.content}>
            <Steps current={step} />
            <Illustration step={step} />
            <Text accessibilityRole="header" style={Type.display}>
              {page.title}
            </Text>
            <Text style={Type.bodyLg}>{page.body}</Text>
          </ScrollView>
          <View style={styles.actionBar}>
            <Button label={page.action} onPress={() => setStep(step + 1)} />
          </View>
        </>
      ) : (
        <ReminderOffer onDone={finishOnboarding} />
      )}
    </SafeAreaView>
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
      <View style={[styles.illustration, styles.white]}>
        <Mascot name="shining" width={144} pop />
        <MoodScale value={4} highlight />
        <Text style={Type.body}>Semua perasaan boleh hadir.</Text>
      </View>
    );
  }
  if (step === 1) {
    return (
      <View style={[styles.illustration, styles.privacy]}>
        <Icon name="lock" />
        <Text style={Type.bodyLgBold}>Privat, tanpa perlu akun.</Text>
      </View>
    );
  }
  return (
    <View style={[styles.illustration, styles.calm]}>
      <Mascot name="hug" width={160} pop />
      <Text style={Type.bodyLgBold}>Pelan-pelan juga boleh.</Text>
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
    <ScrollView contentContainerStyle={styles.content}>
      <Icon name="notification" />
      <Text accessibilityRole="header" style={Type.display}>
        {'Mau diingatkan\nuntuk jeda?'}
      </Text>
      <Text style={Type.bodyLg}>
        Satu pengingat hangat tiap hari. Kamu bisa ubah atau matikan kapan saja.
      </Text>
      <View style={styles.preview}>
        <Text style={Type.subheading}>
          {`Pukul ${formatReminderTime(DEFAULT_REMINDERS.hour, DEFAULT_REMINDERS.minute)}`}
        </Text>
        <Text style={Type.body}>{`“${DAILY_REMINDER_BODY}”`}</Text>
      </View>
      <Button label="Izinkan pengingat" onPress={allow} disabled={busy} />
      <Button variant="outline" label="Nanti aja" onPress={() => void onDone()} disabled={busy} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Palette.background },
  header: { height: 64, paddingHorizontal: 24, paddingTop: 8 },
  content: { paddingHorizontal: 24, paddingBottom: 24, gap: 24 },
  steps: { flexDirection: 'row', gap: 8 },
  step: { flex: 1, height: 6, borderRadius: 3, backgroundColor: Palette.border },
  stepDone: { backgroundColor: Palette.primary },
  illustration: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 8,
    paddingVertical: 16,
    borderRadius: Radius.lg,
  },
  white: { backgroundColor: Palette.surface },
  privacy: { backgroundColor: Tones.blue, paddingVertical: 48 },
  calm: { backgroundColor: Tones.yellow },
  preview: {
    alignSelf: 'stretch',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 24,
    borderRadius: Radius.lg,
    backgroundColor: Palette.surface,
  },
  actionBar: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16 },
});
