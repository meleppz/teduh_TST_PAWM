import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { InfoCard } from '@/components/InfoCard';
import { Mascot } from '@/components/Mascot';
import { getDailyAverages } from '@/services/moodService';
import { describeSleep } from '@/services/sleepInsight';
import { loadSleep, SLEEP_DAYS, type SleepState } from '@/services/tidurkuService';
import { addDays, formatDayMonth, localDay } from '@/utils/date';

type Content = { title: string; body: string; action?: string; unlinked?: boolean };

const PROBLEMS = {
  expired: 'Sesi TidurKu sudah habis.',
  offline: 'TidurKu belum bisa dihubungi.',
  failed: 'TidurKu sedang bermasalah.',
};

async function loadContent(): Promise<Content> {
  const state: SleepState = await loadSleep();
  if (state.status === 'unlinked') {
    return {
      title: 'Tidur · Belum tertaut',
      body: 'Tautkan akun TidurKu untuk melihat mood-mu setelah tidur cukup dan kurang.',
      action: 'Tautkan TidurKu',
      unlinked: true,
    };
  }

  const action = state.problem === 'expired' ? 'Masuk lagi' : 'Kelola tautan';
  const problem = state.problem ? PROBLEMS[state.problem] : null;
  if (!state.data) {
    return { title: 'Tidur · Belum ada data', body: problem ?? 'Data tidur belum bisa diambil.', action };
  }

  const moods = await getDailyAverages(localDay(addDays(new Date(), -SLEEP_DAYS)));
  const { title, body } = describeSleep(state.data.nights, moods);
  const since = formatDayMonth(new Date(state.data.fetchedAt));
  return { title, body: problem ? `${body}\n\n${problem} Data tidur per ${since}.` : body, action };
}

/** Loads what the sleep card says; refreshes whenever the screen regains focus. */
export function useSleepContent(): Content {
  const [content, setContent] = useState<Content>({ title: 'Tidur', body: 'Memuat data tidur…' });

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadContent()
        .then((result) => active && setContent(result))
        .catch((error) => {
          console.warn('Gagal memuat kartu tidur', error);
          if (active) setContent({ title: 'Tidur', body: 'Data tidur belum bisa dimuat.', action: 'Kelola tautan' });
        });
      return () => {
        active = false;
      };
    }, []),
  );

  return content;
}

export function SleepCardView({ content }: { content: Content }) {
  return (
    <InfoCard
      tone="white"
      title={content.title}
      body={content.body}
      actionLabel={content.action}
      onAction={() => router.push('/tidur')}
      art={<Mascot name="sleep" width={72} />}
    />
  );
}

/** What sleep from TidurKu says next to the mood notes, on the Wawasan screen. */
export function SleepCard() {
  return <SleepCardView content={useSleepContent()} />;
}
