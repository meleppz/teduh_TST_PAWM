import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { InfoCard } from '@/components/InfoCard';
import { StackHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { Card } from '@/components/ui/Card';
import { Hero, layout } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Type } from '@/constants/theme';
import { ApiError, NetworkError } from '@/services/api';
import { getTidurkuLink, linkTidurku, unlinkTidurku } from '@/services/tidurkuService';

function explain(error: unknown): string {
  if (error instanceof NetworkError) return 'TidurKu tidak bisa dihubungi. Periksa internetmu atau coba lagi nanti.';
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 404) return 'Email atau kata sandi TidurKu salah.';
    if (error.status === 422) return 'Periksa lagi format email dan kata sandimu.';
    if (error.status === 429) return 'Terlalu sering mencoba. Tunggu sebentar.';
  }
  return 'TidurKu sedang bermasalah. Coba lagi nanti.';
}

/** Links or unlinks the user's own TidurKu account. */
export default function SleepLinkScreen() {
  // Undefined while the saved link is being read.
  const [link, setLink] = useState<{ email: string; expired: boolean } | null | undefined>(undefined);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const saved = await getTidurkuLink();
      setLink(saved);
      if (saved) setEmail(saved.email);
    } catch (error) {
      console.warn('Gagal membaca tautan TidurKu', error);
      setLink(null);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const submit = async () => {
    if (busy) return;
    if (!email.includes('@') || !password) {
      setMessage('Isi email dan kata sandi akun TidurKu-mu.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await linkTidurku(email, password);
      setPassword('');
      router.back();
    } catch (error) {
      setMessage(explain(error));
    } finally {
      setBusy(false);
    }
  };

  const unlink = async () => {
    try {
      await unlinkTidurku();
      setEmail('');
      await refresh();
    } catch (error) {
      console.warn('Gagal memutus tautan TidurKu', error);
      Alert.alert('Belum berhasil', 'Tautan belum bisa diputus. Coba lagi.');
    }
  };

  const needsLogin = link === null || link?.expired === true;

  return (
    <Screen>
      <StackHeader title="TidurKu" />
      <KeyboardAvoidingView style={layout.flex} behavior="padding">
        <ScrollView contentContainerStyle={layout.content} keyboardShouldPersistTaps="handled">
          <Hero title={'Tidur dan\nmood-mu.'} mascot={busy ? 'wait' : 'sleep'} width={128} />
          <Text style={Type.bodyLg}>
            TidurKu adalah pencatat tidur buatan kelompok lain. Teduh membaca jam tidurmu dari sana untuk
            dibandingkan dengan mood-mu.
          </Text>
          <InfoCard
            tone="blue"
            title="Datamu"
            body="Kata sandi dikirim langsung ke TidurKu dan tidak disimpan. Data tidur hanya disimpan di ponsel ini, tidak dikirim ke server Teduh. Teduh tidak mengirim mood atau jurnalmu ke TidurKu."
          />

          {link ? (
            <Text style={[Type.bodyBold, layout.centerText]}>
              {link.expired ? `Sesi untuk ${link.email} sudah habis. Masuk lagi.` : `Tertaut sebagai ${link.email}.`}
            </Text>
          ) : null}

          {needsLogin ? (
            <Card style={styles.form}>
              <TextField
                label="Email TidurKu"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="off"
              />
              <TextField
                label="Kata sandi TidurKu"
                value={password}
                onChangeText={setPassword}
                password
                autoCapitalize="none"
                autoComplete="off"
                error={message || undefined}
                hint="Belum punya akun? Daftar dulu di aplikasi TidurKu."
              />
              <Button label={busy ? 'Menautkan…' : 'Tautkan'} disabled={busy} onPress={() => void submit()} />
            </Card>
          ) : null}

          {link ? <Button variant="outline" label="Putuskan tautan" onPress={() => void unlink()} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { padding: 18, gap: 14 },
});
