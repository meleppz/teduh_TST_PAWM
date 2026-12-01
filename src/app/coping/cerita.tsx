import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Chip } from '@/components/checkin/Chip';
import { InfoCard } from '@/components/InfoCard';
import { Mascot } from '@/components/Mascot';
import { StackHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { Palette, Radius, Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { COPING_EMOTIONS } from '@/data/copingSeed';
import { hasAiConsent, saveAiConsent } from '@/services/aiConsent';
import { ApiError, describeError, type AssistResponse } from '@/services/api';
import { api } from '@/services/apiClient';
import { showsCrisisRisk } from '@/utils/crisis';

const MAX_LENGTH = 500;

type Suggestion = Extract<AssistResponse, { kind: 'suggestion' }>;

/**
 * "Mau cerita sedikit?": the user writes a short complaint and gets one coping technique,
 * chosen by Gemini through the Teduh server. The text is kept only while this screen is open.
 */
export default function StoryScreen() {
  const params = useLocalSearchParams<{ emotion?: string }>();
  const { status, user, token, leaveGuest, signOut } = useAuth();

  // undefined = still reading the saved answer
  const [agreed, setAgreed] = useState<boolean | undefined>(undefined);
  const [emotion, setEmotion] = useState<string>(params.emotion ?? '');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);

  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    hasAiConsent(userId)
      .then((value) => active && setAgreed(value))
      .catch(() => active && setAgreed(false));
    return () => {
      active = false;
    };
  }, [userId]);

  const openCrisisHelp = () => {
    setText('');
    router.replace('/krisis');
  };

  const send = async () => {
    const story = text.trim();
    if (!story || sending || !token) return;

    // Checked on the phone first: a risky story is not sent anywhere.
    if (showsCrisisRisk(story)) {
      openCrisisHelp();
      return;
    }

    setSending(true);
    setError(null);
    try {
      const result = await api.copingAssist(token, { text: story, emotion });
      if (result.kind === 'crisis') openCrisisHelp();
      else setSuggestion(result);
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        await signOut();
        return;
      }
      setError(
        failure instanceof ApiError && failure.status === 429
          ? 'Batas fitur cerita sudah tercapai. Coba lagi nanti, atau pilih latihan di tab Coping.'
          : describeError(failure).message,
      );
    } finally {
      setSending(false);
    }
  };

  const body = () => {
    if (status !== 'signedIn' || !userId) {
      return (
        <ScrollView contentContainerStyle={styles.content}>
          <Mascot name="hug" width={120} />
          <Text accessibilityRole="header" style={Type.title}>
            Fitur ini butuh akun.
          </Text>
          <Text style={Type.bodyLg}>
            Masuk dulu supaya ceritamu bisa diproses dengan aman lewat server Teduh. Latihan di tab
            Coping tetap bisa dipakai tanpa akun.
          </Text>
          <Button label="Masuk atau daftar" onPress={() => void leaveGuest()} />
          <Button variant="outline" label="Kembali ke Coping" onPress={() => router.back()} />
        </ScrollView>
      );
    }

    if (agreed === undefined) return null;
    if (!agreed) {
      return (
        <Consent
          onAgree={async () => {
            await saveAiConsent(userId);
            setAgreed(true);
          }}
        />
      );
    }

    if (suggestion) {
      return (
        <Result
          suggestion={suggestion}
          emotion={emotion}
          onAgain={() => {
            setSuggestion(null);
            setText('');
          }}
        />
      );
    }

    return (
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.headline}>
            <Text accessibilityRole="header" style={[Type.title, styles.headlineText]}>
              Lagi kenapa hari ini?
            </Text>
            <Mascot name={sending ? 'confused' : 'hug'} width={84} pop />
          </View>

          <View style={styles.chips}>
            {COPING_EMOTIONS.map((item) => (
              <Chip
                key={item}
                label={item}
                selected={emotion === item}
                onPress={() => setEmotion(emotion === item ? '' : item)}
              />
            ))}
          </View>

          <TextField
            label="Ceritamu"
            value={text}
            onChangeText={(value) => {
              setText(value);
              setError(null);
            }}
            placeholder="Contoh: besok presentasi dan aku deg-degan."
            multiline
            maxLength={MAX_LENGTH}
            editable={!sending}
            hint={`${text.length}/${MAX_LENGTH} · Jangan tulis nama atau data pribadi.`}
          />

          {error ? (
            <View accessibilityLiveRegion="polite" style={styles.banner}>
              <Text style={styles.bannerText}>{error}</Text>
            </View>
          ) : null}

          <Button
            label={sending ? 'Sedang mencari…' : 'Minta saran'}
            onPress={send}
            disabled={sending || !text.trim()}
          />
          <Button variant="outline" label="Butuh bantuan sekarang" onPress={() => router.push('/krisis')} />
        </ScrollView>
      </KeyboardAvoidingView>
    );
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <StackHeader title="Cerita" />
      {body()}
    </SafeAreaView>
  );
}

/** Shown before the first use: what happens to the text, and the age rule. */
function Consent({ onAgree }: { onAgree: () => Promise<void> }) {
  const [adult, setAdult] = useState(false);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Mascot name="hug" width={110} />
      <Text accessibilityRole="header" style={Type.title}>
        Sebelum cerita
      </Text>
      <InfoCard
        title="Dibantu AI"
        body="Ceritamu dikirim ke server Teduh, lalu ke Google Gemini untuk memilih satu latihan. Teduh tidak menyimpannya."
      />
      <InfoCard
        tone="yellow"
        title="Jangan tulis data pribadi"
        body="Di layanan gratis ini, Google bisa memakai teksnya dan peninjau bisa membacanya. Jangan sebut nama, nomor, alamat, atau hal yang sangat pribadi."
      />
      <InfoCard
        tone="blueSoft"
        title="Bukan konselor"
        body="Saran AI bisa keliru. Ini bukan diagnosis dan bukan pengganti bantuan profesional."
      />
      <View style={styles.chips}>
        <Chip label="Saya berusia 18 tahun atau lebih" selected={adult} onPress={() => setAdult(!adult)} />
      </View>
      <Button label="Setuju, lanjut" onPress={() => void onAgree()} disabled={!adult} />
      <Button variant="outline" label="Nggak dulu" onPress={() => router.back()} />
    </ScrollView>
  );
}

function Result({
  suggestion,
  emotion,
  onAgain,
}: {
  suggestion: Suggestion;
  emotion: string;
  onAgain: () => void;
}) {
  const { technique, message, reason, source } = suggestion;
  const journal = technique.kind === 'journal';

  const start = () => {
    if (journal) router.push('/jurnal');
    else router.push({ pathname: '/coping/[id]', params: { id: technique.id, ...(emotion ? { emotion } : {}) } });
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Mascot name="shining" width={120} pop />
      <Text accessibilityRole="header" style={Type.title}>
        Coba ini, ya.
      </Text>
      <Text style={Type.bodyLg}>{message}</Text>
      <InfoCard
        tone="yellowSoft"
        title={technique.name}
        body={`${technique.minutes} menit · ${technique.description}${reason ? `\n\n${reason}` : ''}`}
        actionLabel={journal ? 'Buka jurnal' : 'Mulai latihan'}
        onAction={start}
      />
      <Text style={Type.caption}>
        {source === 'ai'
          ? 'Saran ini dibuat AI dan bisa keliru. Bukan pengganti bantuan profesional.'
          : 'Saran AI sedang tidak tersedia. Ini pilihan dari rekomendasi biasa.'}
      </Text>
      <Button variant="outline" label="Cerita lagi" onPress={onAgain} />
      <Button variant="outline" label="Butuh bantuan sekarang" onPress={() => router.push('/krisis')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Palette.background },
  flex: { flex: 1 },
  content: { paddingHorizontal: 24, paddingBottom: 24, gap: 16 },
  headline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headlineText: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  banner: {
    padding: 14,
    borderRadius: Radius.md,
    backgroundColor: '#FFF5F5', // Danger/50
    borderWidth: 1.5,
    borderColor: Palette.danger,
  },
  bannerText: { ...Type.bodyBold, color: Palette.error },
});
