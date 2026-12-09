import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { InfoCard } from '@/components/InfoCard';
import { StackHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { Card } from '@/components/ui/Card';
import { Hero, layout, Loading } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Type } from '@/constants/theme';
import { ApiError, NetworkError } from '@/services/api';
import {
  linkHealthify,
  loadMedicines,
  unlinkHealthify,
  type Medicine,
  type MedicineState,
} from '@/services/healthifyService';
import { formatDayMonth } from '@/utils/date';

const PROBLEMS = {
  expired: 'Sesi Healthify sudah habis. Masuk lagi untuk memperbarui.',
  offline: 'Healthify belum bisa dihubungi.',
  failed: 'Healthify sedang bermasalah.',
};

function explain(error: unknown): string {
  if (error instanceof NetworkError) return 'Healthify tidak bisa dihubungi. Periksa internetmu atau coba lagi nanti.';
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Email atau kata sandi Healthify salah.';
    if (error.status === 422) return 'Periksa lagi emailmu. Kata sandi Healthify minimal 8 karakter.';
    if (error.status === 429) return 'Terlalu sering mencoba. Tunggu sebentar.';
  }
  return 'Healthify sedang bermasalah. Coba lagi nanti.';
}

const amount = (value: number) => String(value).replace('.', ',');

/** Repeats what Healthify holds. Teduh gives no advice about medicine. */
function describe({ unit, dosePerIntake, intakesPerDay, stock, daysLeft }: Medicine): string {
  const name = unit || 'unit';
  const left = daysLeft === null ? '' : `, cukup sekitar ${amount(daysLeft)} hari`;
  return `${amount(dosePerIntake)} ${name} sekali minum, ${intakesPerDay} kali sehari.\nSisa ${amount(stock)} ${name}${left}.`;
}

/** Links the user's own Healthify account and lists their medicines. */
export default function MedicineScreen() {
  // Undefined while the saved link and list are being read.
  const [state, setState] = useState<MedicineState | undefined>(undefined);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const next = await loadMedicines();
      setState(next);
      if (next.status === 'linked') setEmail(next.email);
    } catch (error) {
      console.warn('Gagal memuat daftar obat', error);
      setState({ status: 'unlinked' });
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
      setMessage('Isi email dan kata sandi akun Healthify-mu.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await linkHealthify(email, password);
      setPassword('');
      await refresh();
    } catch (error) {
      setMessage(explain(error));
    } finally {
      setBusy(false);
    }
  };

  const unlink = async () => {
    try {
      await unlinkHealthify();
      setEmail('');
      await refresh();
    } catch (error) {
      console.warn('Gagal memutus tautan Healthify', error);
      Alert.alert('Belum berhasil', 'Tautan belum bisa diputus. Coba lagi.');
    }
  };

  const linked = state?.status === 'linked' ? state : null;
  const needsLogin = state?.status === 'unlinked' || linked?.problem === 'expired';

  return (
    <Screen>
      <StackHeader title="Obat" />
      {state === undefined ? (
        <Loading />
      ) : (
        <KeyboardAvoidingView style={layout.flex} behavior="padding">
          <ScrollView contentContainerStyle={layout.content} keyboardShouldPersistTaps="handled">
            <Hero title={'Lemari\nobatmu.'} mascot={busy ? 'wait' : 'company'} width={128} />

            {linked ? (
              <>
                <Text style={[Type.bodyBold, layout.centerText]}>{`Tertaut sebagai ${linked.email}.`}</Text>
                {linked.problem ? (
                  <InfoCard
                    tone="yellow"
                    title={PROBLEMS[linked.problem]}
                    body={
                      linked.data
                        ? `Daftar di bawah per ${formatDayMonth(new Date(linked.data.fetchedAt))}.`
                        : 'Daftar obat belum bisa diambil.'
                    }
                  />
                ) : null}
                {linked.data?.medicines.length === 0 ? (
                  <InfoCard tone="white" title="Belum ada obat" body="Tambahkan obat di aplikasi Healthify." />
                ) : null}
                {linked.data?.medicines.map((medicine) => (
                  <InfoCard key={medicine.id} tone="white" title={medicine.name} body={describe(medicine)} />
                ))}
              </>
            ) : (
              <>
                <Text style={Type.bodyLg}>
                  Healthify adalah pencatat obat buatan kelompok lain. Teduh bisa menampilkan daftar obatmu dari
                  sana.
                </Text>
                <InfoCard
                  tone="blue"
                  title="Datamu"
                  body="Kata sandi dikirim langsung ke Healthify dan tidak disimpan. Daftar obat hanya disimpan di ponsel ini, tidak dikirim ke server Teduh. Teduh tidak mengirim mood atau jurnalmu ke Healthify."
                />
              </>
            )}

            {needsLogin ? (
              <Card style={styles.form}>
                <TextField
                  label="Email Healthify"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="off"
                />
                <TextField
                  label="Kata sandi Healthify"
                  value={password}
                  onChangeText={setPassword}
                  password
                  autoCapitalize="none"
                  autoComplete="off"
                  error={message || undefined}
                  hint="Belum punya akun? Daftar dulu di aplikasi Healthify."
                />
                <Button label={busy ? 'Menautkan…' : 'Tautkan'} disabled={busy} onPress={() => void submit()} />
              </Card>
            ) : null}

            {linked ? (
              <>
                <Button variant="outline" label="Putuskan tautan" onPress={() => void unlink()} />
                <Text style={[Type.caption, layout.centerText]}>
                  Ubah daftar obat di Healthify. Teduh hanya membaca, bukan memberi saran obat.
                </Text>
              </>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { padding: 18, gap: 14 },
});
