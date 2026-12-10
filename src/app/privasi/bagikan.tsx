import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, Share, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { InfoCard } from '@/components/InfoCard';
import { RowCard } from '@/components/RowCard';
import { StackHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { Card } from '@/components/ui/Card';
import { Hero, layout } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Palette, Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { ApiError, NetworkError, type FederationApp } from '@/services/api';
import { api } from '@/services/apiClient';
import { linkHealthifyViaTeduh } from '@/services/healthifyService';
import { setViaTeduhFlag, turnOffViaTeduh, type ViaTeduh } from '@/services/federationService';
import { isSyncEnabled, setSyncEnabled } from '@/services/syncService';
import { linkTidurkuViaTeduh } from '@/services/tidurkuService';
import { CITIES, getCity } from '@/services/weatherService';

type Group = { name: string; allowed: boolean };

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      groups: Group[];
      backupOn: boolean;
      /** The city counted in anonymous city statistics, or null (not sharing). */
      statCity: string | null;
      /** The city found for the weather card: the one the switch would share. */
      weatherCity: string | null;
      /** The other apps this account is logged in to automatically (shared account). */
      apps: { app: FederationApp; enabled: boolean }[];
    };

const APP_NAMES: Record<FederationApp, string> = { healthify: 'Healthify', tidurku: 'TidurKu' };
const viaTeduh = (app: FederationApp, password?: string): Promise<ViaTeduh> =>
  app === 'healthify' ? linkHealthifyViaTeduh(password) : linkTidurkuViaTeduh(password);

const cityName = (id: string) => CITIES.find((city) => city.id === id)?.name ?? id;

function explain(error: unknown): string {
  if (error instanceof NetworkError) return 'Tidak bisa terhubung ke server. Periksa internetmu lalu coba lagi.';
  if (error instanceof ApiError && error.status === 401) {
    return 'Sesimu sudah habis. Keluar lalu masuk lagi lewat Profil.';
  }
  return 'Server belum bisa memproses permintaan ini. Coba lagi sebentar lagi.';
}

const title = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

/**
 * The user decides which other app may read their well-being summary (FR-05, UC-12), and finds
 * the code that app needs. Nothing is shared until a switch is turned on.
 */
export default function ShareScreen() {
  const { status, user, token, leaveGuest } = useAuth();
  const signedIn = status === 'signedIn';
  const [state, setState] = useState<State>({ status: 'loading' });
  const [busy, setBusy] = useState(false);
  /** The app whose own password is being asked for, once, to join an existing account. */
  const [askPassword, setAskPassword] = useState<FederationApp | null>(null);
  const [appPassword, setAppPassword] = useState('');
  const [appMessage, setAppMessage] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const [available, consents, backupOn, mine, weatherCity, shared] = await Promise.all([
        api.listConsentGroups(token),
        api.listConsents(token),
        isSyncEnabled(),
        api.myCity(token),
        getCity(),
        // A server that does not have the shared account yet simply shows no switches.
        api.federation(token).catch(() => ({ apps: [] })),
      ]);
      // The server is the truth; the phone keeps a copy so the automatic login needs no extra call.
      await Promise.all(shared.apps.map((item) => setViaTeduhFlag(item.app, item.enabled)));
      const allowed = new Set(consents.map((item) => item.group));
      // A group that lost its API key stays listed while it has consent, so it can be revoked.
      const names = new Set([...available.map((item) => item.group), ...allowed]);
      setState({
        status: 'ready',
        groups: [...names].sort().map((name) => ({ name, allowed: allowed.has(name) })),
        backupOn,
        statCity: mine.city,
        weatherCity,
        apps: shared.apps.map((item) => ({ app: item.app, enabled: item.enabled })),
      });
    } catch (error) {
      setState({ status: 'error', message: explain(error) });
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const change = async (name: string, allow: boolean, turnOnBackup: boolean) => {
    if (!token) return;
    setBusy(true);
    try {
      // Consent first: when it fails, the backup is not switched on either.
      if (allow) await api.grantConsent(token, name);
      else await api.revokeConsent(token, name);
      if (turnOnBackup) await setSyncEnabled(true);
    } catch (error) {
      Alert.alert('Belum berhasil', explain(error));
    } finally {
      await load();
      setBusy(false);
    }
  };

  const toggle = (group: Group, backupOn: boolean) => {
    if (busy) return;
    if (group.allowed) {
      void change(group.name, false, false);
      return;
    }
    const shared = `${title(group.name)} bisa melihat rata-rata mood 7 hari terakhir, skor WHO-5 terakhir, dan kapan datanya terakhir berubah. Jurnal dan isi check-in tidak dibagikan.`;
    const backup =
      '\n\nUntuk itu “Cadangkan ke server” ikut dinyalakan: check-in mood, hasil dan jawaban WHO-5, serta riwayat coping dikirim ke server Teduh.';
    Alert.alert(`Izinkan ${title(group.name)}?`, backupOn ? shared : shared + backup, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Izinkan', onPress: () => void change(group.name, true, !backupOn) },
    ]);
  };

  const changeCity = async (city: string | null, turnOnBackup: boolean) => {
    if (!token) return;
    setBusy(true);
    try {
      // The city first: when it fails, the backup is not switched on either.
      await api.setMyCity(token, city);
      if (turnOnBackup) await setSyncEnabled(true);
    } catch (error) {
      Alert.alert('Belum berhasil', explain(error));
    } finally {
      await load();
      setBusy(false);
    }
  };

  const toggleCity = (ready: Extract<State, { status: 'ready' }>) => {
    if (busy) return;
    if (ready.statCity) {
      void changeCity(null, false);
      return;
    }
    if (!ready.weatherCity) {
      Alert.alert('Butuh lokasi', 'Izinkan lokasi supaya kotamu diketahui, lalu nyalakan lagi pilihan ini.', [
        { text: 'Batal', style: 'cancel' },
        { text: 'Atur lokasi', onPress: () => router.push('/kota') },
      ]);
      return;
    }
    const name = cityName(ready.weatherCity);
    const shared = `Rata-rata mood dan skor WHO-5 kamu ikut dihitung dalam statistik ${name}, bersama pengguna lain di kota itu. Hasilnya anonim dan baru tampil kalau minimal 5 orang ikut. Nama kota dan angka itu bisa dibaca aplikasi lain yang punya izin dari Teduh. Jurnal dan isi check-in tidak ikut.`;
    const backup =
      '\n\nUntuk itu “Cadangkan ke server” ikut dinyalakan: check-in mood, hasil dan jawaban WHO-5, serta riwayat coping dikirim ke server Teduh.';
    Alert.alert(`Ikut statistik ${name}?`, ready.backupOn ? shared : shared + backup, [
      { text: 'Batal', style: 'cancel' },
      { text: 'Ikut', onPress: () => void changeCity(ready.weatherCity, !ready.backupOn) },
    ]);
  };

  /** Tells the user how the automatic login went. A password is only asked for when it is needed. */
  const report = (app: FederationApp, result: ViaTeduh) => {
    const name = APP_NAMES[app];
    if (result.status === 'ok') {
      setAskPassword(null);
      setAppPassword('');
      setAppMessage('');
      Alert.alert('Tersambung', `Kamu masuk ke ${name} dengan akun Teduh.`);
    } else if (result.status === 'needsPassword') {
      setAskPassword(app);
      setAppMessage('');
    } else if (result.status === 'wrongPassword') {
      setAppMessage(`Kata sandi ${name} salah.`);
    } else if (result.status === 'unavailable') {
      Alert.alert(
        'Belum bisa masuk otomatis',
        `${name} belum bisa menerima masuk otomatis dari Teduh, atau belum menjawab. Pilihanmu tersimpan dan dicoba lagi saat kamu membuka ${name} di Teduh. Sementara itu kamu tetap bisa masuk dengan email dan kata sandi ${name}.`,
      );
    }
  };

  const changeApp = async (app: FederationApp, on: boolean) => {
    if (!token) return;
    setBusy(true);
    try {
      await api.setFederation(token, app, on);
      await setViaTeduhFlag(app, on);
      if (on) report(app, await viaTeduh(app));
      else {
        await turnOffViaTeduh(app);
        if (askPassword === app) setAskPassword(null);
      }
    } catch (error) {
      Alert.alert('Belum berhasil', explain(error));
    } finally {
      await load();
      setBusy(false);
    }
  };

  const toggleApp = (app: FederationApp, enabled: boolean) => {
    if (busy) return;
    if (enabled) {
      void changeApp(app, false);
      return;
    }
    const name = APP_NAMES[app];
    Alert.alert(
      `Masuk ke ${name} otomatis?`,
      `Teduh memberi ${name} bukti singkat bahwa kamu pemilik akun ini: emailmu dan namamu. Kata sandi tidak dikirim. Kalau ${name} sudah punya akun dengan emailmu, kamu diminta kata sandi ${name} sekali. Data mood dan jurnalmu tidak ikut.`,
      [
        { text: 'Batal', style: 'cancel' },
        { text: 'Aktifkan', onPress: () => void changeApp(app, true) },
      ],
    );
  };

  const submitPassword = async () => {
    if (!askPassword || busy) return;
    if (!appPassword) {
      setAppMessage('Isi kata sandi akunnya.');
      return;
    }
    setBusy(true);
    try {
      report(askPassword, await viaTeduh(askPassword, appPassword));
    } finally {
      setAppPassword('');
      setBusy(false);
    }
  };

  const shareCode = () => {
    if (!user) return;
    Share.share({ message: user.id }).catch((error) => console.warn('Gagal membagikan kode', error));
  };

  return (
    <Screen>
      <StackHeader title="Bagikan ke aplikasi lain" />
      <ScrollView contentContainerStyle={layout.content}>
        <Hero
          title={'Kamu yang\nmenentukan.'}
          mascot={state.status === 'loading' && signedIn ? 'wait' : 'lock'}
          width={112}
        />
        <Text style={Type.bodyLg}>
          Kamu bisa mengizinkan aplikasi lain membaca ringkasan kesejahteraanmu. Semua izin mati sampai kamu
          menyalakannya, dan bisa dicabut kapan saja.
        </Text>

        {!signedIn ? (
          <>
            <InfoCard
              tone="yellow"
              title="Perlu akun"
              body="Berbagi ringkasan butuh akun Teduh. Catatan yang sudah ada di ponsel ini tidak hilang."
            />
            <Button label="Masuk atau daftar" onPress={() => void leaveGuest()} />
          </>
        ) : (
          <>
            <Card fill={Palette.surface} style={styles.codeCard}>
              <Text style={Type.bodyLgBold}>Kode Teduh kamu</Text>
              <Text selectable style={Type.body}>
                {user?.id}
              </Text>
              <Text style={Type.caption}>Masukkan kode ini di aplikasi yang kamu izinkan.</Text>
              <Button variant="outline" label="Bagikan kode" onPress={shareCode} />
            </Card>

            {state.status === 'loading' ? <Text style={Type.body}>Memuat…</Text> : null}

            {state.status === 'error' ? (
              <InfoCard
                tone="yellow"
                title="Belum bisa dimuat"
                body={state.message}
                actionLabel="Coba lagi"
                onAction={() => {
                  setState({ status: 'loading' });
                  void load();
                }}
              />
            ) : null}

            {state.status === 'ready' ? (
              <>
                {state.groups.length === 0 ? (
                  <Text style={Type.body}>Belum ada aplikasi lain yang terdaftar.</Text>
                ) : (
                  state.groups.map((group) => (
                    <RowCard
                      key={group.name}
                      icon="lock"
                      tone="blueSoft"
                      title={title(group.name)}
                      subtitle={group.allowed ? 'Boleh melihat ringkasanmu' : 'Tidak diizinkan'}
                      role="switch"
                      checked={group.allowed}
                      onPress={() => toggle(group, state.backupOn)}
                    />
                  ))
                )}
                <Text style={layout.section}>Statistik kota</Text>
                <RowCard
                  icon="home"
                  tone="blueSoft"
                  title="Ikut statistik kotamu"
                  subtitle={
                    state.statCity
                      ? `Ikut dihitung di ${cityName(state.statCity)}`
                      : 'Tidak ikut. Angkamu tidak masuk statistik kota mana pun'
                  }
                  role="switch"
                  checked={state.statCity !== null}
                  onPress={() => toggleCity(state)}
                />
                <Text style={layout.section}>Masuk otomatis</Text>
                {state.apps.map((item) => (
                  <RowCard
                    key={item.app}
                    icon="lock"
                    tone="blueSoft"
                    title={`Masuk ke ${APP_NAMES[item.app]} otomatis`}
                    subtitle={
                      item.enabled
                        ? 'Aktif. Akun Teduh dipakai untuk masuk'
                        : 'Mati. Masuk dengan email dan kata sandi di aplikasinya'
                    }
                    role="switch"
                    checked={item.enabled}
                    onPress={() => toggleApp(item.app, item.enabled)}
                  />
                ))}
                {askPassword ? (
                  <Card style={styles.codeCard}>
                    <TextField
                      label={`Kata sandi akun ${APP_NAMES[askPassword]}`}
                      value={appPassword}
                      onChangeText={setAppPassword}
                      password
                      autoCapitalize="none"
                      autoComplete="off"
                      error={appMessage || undefined}
                      hint={`${APP_NAMES[askPassword]} sudah punya akun dengan emailmu. Cukup sekali; kata sandinya tidak disimpan.`}
                    />
                    <Button label={busy ? 'Menyambungkan…' : 'Sambungkan'} disabled={busy} onPress={() => void submitPassword()} />
                  </Card>
                ) : null}
                {!state.backupOn && (state.statCity || state.groups.some((group) => group.allowed)) ? (
                  <InfoCard
                    tone="yellow"
                    title="Cadangan sedang mati"
                    body="Data yang mereka lihat tidak diperbarui, tetapi data lama masih bisa dibaca. Matikan izin atau statistik kota kalau mau menghentikan akses."
                  />
                ) : null}
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  codeCard: { gap: 8, padding: 18 },
});
