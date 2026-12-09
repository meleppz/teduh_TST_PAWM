import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/Button';
import { ProgressRing } from '@/components/charts/ProgressRing';
import { CitySleepCard } from '@/components/CitySleepCard';
import { InfoCard } from '@/components/InfoCard';
import { StackHeader } from '@/components/ScreenHeader';
import { SleepCard } from '@/components/SleepCard';
import { WeatherCard } from '@/components/WeatherCard';
import { Card } from '@/components/ui/Card';
import { Hero, layout, Loading } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Type, type Tone } from '@/constants/theme';
import { loadInsights, type InsightState } from '@/services/insightService';
import { formatDayRange, parseDay } from '@/utils/date';

/** Good news is soft yellow, a heavier pattern is yellow, anything else is blue. */
function toneOf(key: string): Tone {
  if (key.startsWith('lighter-')) return 'yellowSoft';
  if (key.startsWith('heavier-')) return 'yellow';
  return 'blue';
}

/** Patterns from the user's own check-ins, shown after 14 of them (FR-22 to FR-24). */
export default function InsightsScreen() {
  const [state, setState] = useState<InsightState | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadInsights()
        .then((result) => active && setState(result))
        .catch((error) => {
          console.warn('Gagal memuat wawasan', error);
          if (active) setState({ status: 'locked', count: 0, needed: 14 });
        });
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <Screen>
      <StackHeader title="Wawasan" />
      {state === undefined ? (
        <Loading />
      ) : state.status === 'locked' ? (
        <Locked count={state.count} needed={state.needed} />
      ) : (
        <Ready state={state} />
      )}
    </Screen>
  );
}

function Locked({ count, needed }: { count: number; needed: number }) {
  const remaining = Math.max(0, needed - count);

  return (
    <ScrollView contentContainerStyle={layout.content}>
      <Hero title={'Pola kecil,\nmakin terlihat.'} mascot="look" width={120} />
      <Card style={styles.ringCard}>
        <ProgressRing value={count} max={needed} size={168} accessibilityLabel={`${count} dari ${needed} check-in`}>
          <Text style={Type.stat}>{count}</Text>
          <Text style={Type.soft}>{`dari ${needed}`}</Text>
        </ProgressRing>
        <Text style={[Type.heading, layout.centerText]}>{`Butuh ${remaining} check-in lagi`}</Text>
        <Text style={[Type.body, layout.centerText]}>
          {`Setelah ${needed} check-in, Teduh bisa merangkum pola yang teramati dari catatanmu.`}
        </Text>
      </Card>
      <Button label="Check-in hari ini" onPress={() => router.push('/checkin')} />
      {/* Sleep is compared per day, so it does not have to wait for the 14 check-ins. */}
      <SleepCard />
      <CitySleepCard />
    </ScrollView>
  );
}

function Ready({ state }: { state: Extract<InsightState, { status: 'ready' }> }) {
  const range = formatDayRange(parseDay(state.firstDay), parseDay(state.lastDay));

  return (
    <ScrollView contentContainerStyle={layout.content}>
      <Hero
        title="Kenali ritmemu."
        subtitle={`Dari ${state.count} check-in · ${range}`}
        mascot="shining"
        width={108}
      />

      {state.cards.length === 0 ? (
        <InfoCard
          title="Belum ada pola yang menonjol"
          body="Terus catat konteks di check-in-mu. Pola akan terlihat seiring waktu."
        />
      ) : (
        state.cards.map((card) => (
          <InfoCard key={card.key} tone={toneOf(card.key)} title={card.title} body={card.body} />
        ))
      )}

      {/* Sleep comes from TidurKu, weather from Healthify. Weather is not compared with mood. */}
      <SleepCard />
      <CitySleepCard />
      <WeatherCard />
      <Text style={[Type.caption, layout.centerText]}>Ini pola yang teramati, bukan diagnosis.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  ringCard: { alignItems: 'center', gap: 10, padding: 22 },
});
