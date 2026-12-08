import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { InfoCard } from '@/components/InfoCard';
import { RowCard } from '@/components/RowCard';
import { StackHeader } from '@/components/ScreenHeader';
import { Palette, Radius, Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { ApiError, NetworkError } from '@/services/api';
import { api } from '@/services/apiClient';
import { isSyncEnabled, setSyncEnabled } from '@/services/syncService';

type Group = { name: string; allowed: boolean };

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; groups: Group[]; backupOn: boolean };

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

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const [available, consents, backupOn] = await Promise.all([
        api.listConsentGroups(token),
        api.listConsents(token),
        isSyncEnabled(),
      ]);
      const allowed = new Set(consents.map((item) => item.group));
      // A group that lost its API key stays listed while it has consent, so it can be revoked.
      const names = new Set([...available.map((item) => item.group), ...allowed]);
      setState({
        status: 'ready',
        groups: [...names].sort().map((name) => ({ name, allowed: allowed.has(name) })),
        backupOn,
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

  const shareCode = () => {
    if (!user) return;
    Share.share({ message: user.id }).catch((error) => console.warn('Gagal membagikan kode', error));
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <StackHeader title="Bagikan ke aplikasi lain" />
      <ScrollView contentContainerStyle={styles.content}>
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
            <View style={styles.codeCard}>
              <Text style={Type.bodyLgBold}>Kode Teduh kamu</Text>
              <Text selectable style={Type.body}>
                {user?.id}
              </Text>
              <Text style={Type.caption}>Masukkan kode ini di aplikasi yang kamu izinkan.</Text>
              <Button variant="outline" label="Bagikan kode" onPress={shareCode} />
            </View>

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
                      trailing={group.allowed ? 'toggle-on' : 'toggle-off'}
                      role="switch"
                      checked={group.allowed}
                      onPress={() => toggle(group, state.backupOn)}
                    />
                  ))
                )}
                {!state.backupOn && state.groups.some((group) => group.allowed) ? (
                  <InfoCard
                    tone="yellow"
                    title="Cadangan sedang mati"
                    body="Ringkasan yang mereka lihat tidak diperbarui, tetapi data lama masih bisa dibaca. Matikan izinnya kalau mau menghentikan akses."
                  />
                ) : null}
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Palette.background },
  content: { paddingHorizontal: 24, paddingBottom: 24, gap: 16 },
  codeCard: { gap: 8, padding: 18, borderRadius: Radius.lg, backgroundColor: Palette.surface },
});
