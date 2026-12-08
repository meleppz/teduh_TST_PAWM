import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/checkin/Chip';
import { InfoCard } from '@/components/InfoCard';
import { StackHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { CenterHero, Hero, layout, Loading, Notice } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Type } from '@/constants/theme';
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
        <ScrollView contentContainerStyle={layout.content}>
          <CenterHero
            mascot="lock"
            title="Fitur ini butuh akun."
            body="Masuk dulu supaya ceritamu bisa diproses dengan aman lewat server Teduh. Latihan di tab Coping tetap bisa dipakai tanpa akun."
          />
          <Button label="Masuk atau daftar" onPress={() => void leaveGuest()} />
          <Button variant="outline" label="Kembali ke Coping" onPress={() => router.back()} />
        </ScrollView>
      );
    }

    if (agreed === undefined) return <Loading />;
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
      <KeyboardAvoidingView style={layout.flex} behavior="padding">
        <ScrollView contentContainerStyle={layout.content} keyboardShouldPersistTaps="handled">
          <Hero
            title="Lagi kenapa hari ini?"
            subtitle={sending ? 'Sebentar, aku baca dulu.' : 'Tulis sependek apa pun.'}
            mascot={sending ? 'wait' : 'company'}
            width={116}
            pop
          />

          <View style={layout.chips}>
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

          {error ? <Notice message={error} /> : null}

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
    <Screen sky="calm">
      <StackHeader title="Cerita" />
      {body()}
    </Screen>
  );
}

/** Shown before the first use: what happens to the text, and the age rule. */
function Consent({ onAgree }: { onAgree: () => Promise<void> }) {
  const [adult, setAdult] = useState(false);

  return (
    <ScrollView contentContainerStyle={layout.content}>
      <Hero title="Sebelum cerita" subtitle="Baca sebentar, ya." mascot="lock" width={104} />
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
      <View style={layout.chips}>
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
    <ScrollView contentContainerStyle={layout.content}>
      <CenterHero mascot="shining" width={160} title="Coba ini, ya." body={message} />
      <InfoCard
        tone="yellowSoft"
        title={technique.name}
        body={`${technique.minutes} menit · ${technique.description}${reason ? `\n\n${reason}` : ''}`}
        actionLabel={journal ? 'Buka jurnal' : 'Mulai latihan'}
        onAction={start}
      />
      <Text style={[Type.caption, layout.centerText]}>
        {source === 'ai'
          ? 'Saran ini dibuat AI dan bisa keliru. Bukan pengganti bantuan profesional.'
          : 'Saran AI sedang tidak tersedia. Ini pilihan dari rekomendasi biasa.'}
      </Text>
      <Button variant="outline" label="Cerita lagi" onPress={onAgain} />
      <Button variant="outline" label="Butuh bantuan sekarang" onPress={() => router.push('/krisis')} />
    </ScrollView>
  );
}
