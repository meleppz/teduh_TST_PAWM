import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { LineChart, type ChartPoint } from '@/components/charts/LineChart';
import { MonthSky, WeekSky } from '@/components/charts/MoodSky';
import { InfoCard } from '@/components/InfoCard';
import { MoodCloud } from '@/components/MoodCloud';
import { TabHeader } from '@/components/ScreenHeader';
import { SleepDuration } from '@/components/SleepDuration';
import { useTabSpace } from '@/components/TabBar';
import { Card } from '@/components/ui/Card';
import { CenterHero, layout, Loading, Segmented } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Radius, Ramp, Type } from '@/constants/theme';
import { useHistoryData } from '@/hooks/use-history-data';
import { useSleepNights } from '@/hooks/use-sleep';
import { BACKFILL_DAYS, backfillDays, type MoodEntry } from '@/services/moodService';
import type { Night } from '@/services/sleepInsight';
import type { Assessment } from '@/services/who5Service';
import {
  addDays,
  formatDayRange,
  formatMonthYear,
  formatRelativeDay,
  formatShortDate,
  formatTimeId,
  localDay,
} from '@/utils/date';
import { entrySummary } from '@/utils/entry';
import { formatAverage } from '@/utils/format';

type Range = 'week' | 'month';

export default function RiwayatScreen() {
  const { loading, recent, averages, assessments } = useHistoryData();
  const [range, setRange] = useState<Range>('week');
  const nights = useSleepNights();
  const space = useTabSpace();
  const now = new Date();

  const isEmpty = !loading && recent.length === 0;

  return (
    <Screen sky="morning" edges={['top']}>
      <TabHeader
        title="Ritmemu"
        right={
          loading || isEmpty ? null : (
            <Segmented<Range>
              value={range}
              onChange={setRange}
              options={[
                { value: 'week', label: 'Minggu' },
                { value: 'month', label: 'Bulan' },
              ]}
            />
          )
        }
      />
      {loading ? (
        <Loading />
      ) : (
        <ScrollView contentContainerStyle={[layout.content, { paddingBottom: space }]}>
          {isEmpty ? <EmptyState /> : <MoodCard now={now} range={range} averages={averages} />}

          {nights.length > 0 ? <SleepTile now={now} nights={nights} /> : null}

          {recent.length > 0 ? <Text style={layout.section}>Terakhir kamu ceritakan</Text> : null}
          {recent.map((entry) => (
            <RecentCard key={entry.id} entry={entry} />
          ))}

          <Who5Section assessments={assessments} />
        </ScrollView>
      )}
    </Screen>
  );
}

function EmptyState() {
  return (
    <>
      <CenterHero
        mascot="look"
        title={'Cerita pertamamu\nbelum dimulai.'}
        body="Setelah check-in, perjalanan perasaanmu muncul di sini sebagai awan-awan kecil."
      />
      <Button label="Check-in pertama" onPress={() => router.push('/checkin')} />
    </>
  );
}

/** The week as a sky or the month as a calendar, with the average of what is shown. */
function MoodCard({ now, range, averages }: { now: Date; range: Range; averages: Record<string, number> }) {
  const fillable = new Set(backfillDays(now));
  const from =
    range === 'week' ? addDays(now, -6) : new Date(now.getFullYear(), now.getMonth(), 1);
  const shown = Object.entries(averages).filter(([day]) => day >= localDay(from) && day <= localDay(now));
  const average = shown.length ? shown.reduce((sum, [, value]) => sum + value, 0) / shown.length : null;
  const missed = [...fillable].some((day) => averages[day] === undefined);

  return (
    <Card style={styles.sky}>
      <View style={styles.skyHead}>
        <Text style={Type.soft}>{range === 'week' ? formatDayRange(from, now) : formatMonthYear(now)}</Text>
        {average !== null ? (
          <Text style={styles.average}>
            {formatAverage(average)}
            <Text style={Type.soft}> rata-rata</Text>
          </Text>
        ) : null}
      </View>
      {range === 'week' ? (
        <WeekSky now={now} averages={averages} fillable={fillable} />
      ) : (
        <MonthSky now={now} averages={averages} fillable={fillable} />
      )}
      {missed ? (
        <Text style={[Type.soft, layout.centerText]}>
          {range === 'week'
            ? `Hari terlewat bisa diisi sampai ${BACKFILL_DAYS} hari ke belakang lewat tampilan Bulan.`
            : `Awan bertanda + bisa kamu isi, sampai ${BACKFILL_DAYS} hari ke belakang. Boleh juga dibiarkan.`}
        </Text>
      ) : null}
    </Card>
  );
}

/** Average of the nights of the last seven days, with one bar per night. */
function SleepTile({ now, nights }: { now: Date; nights: Night[] }) {
  const from = localDay(addDays(now, -6));
  const week = nights.filter((night) => night.day >= from);
  if (week.length === 0) return null;
  const average = week.reduce((sum, night) => sum + night.minutes, 0) / week.length;
  const longest = Math.max(...week.map((night) => night.minutes));

  return (
    <Card onPress={() => router.push('/wawasan')}>
      <Text style={Type.subheading}>Tidur rata-rata</Text>
      <View style={styles.sleepRow}>
        <View>
          <SleepDuration minutes={average} />
          <Text style={Type.soft}>{`${week.length} malam terakhir`}</Text>
        </View>
        <View style={styles.bars}>
          {week.map((night) => (
            <View
              key={night.day}
              style={[styles.bar, { height: 12 + (44 * night.minutes) / longest }, night.minutes >= 420 && styles.barFull]}
            />
          ))}
        </View>
      </View>
    </Card>
  );
}

function RecentCard({ entry }: { entry: MoodEntry }) {
  const date = new Date(entry.createdAt);
  const open = () => router.push({ pathname: '/checkin/[id]', params: { id: String(entry.id) } });

  return (
    <InfoCard
      tone="white"
      title={`${formatRelativeDay(date)} · ${entry.enteredAt ? 'diisi belakangan' : formatTimeId(date)}`}
      body={entrySummary(entry)}
      art={<MoodCloud mood={entry.mood} width={46} />}
      onPress={open}
    />
  );
}

function Who5Section({ assessments }: { assessments: Assessment[] }) {
  if (assessments.length === 0) {
    return (
      <InfoCard
        tone="blueSoft"
        title="Skor WHO-5"
        body="Belum ada hasil. Kamu bisa mulai saat siap."
        actionLabel="Kenali WHO-5"
        onAction={() => router.push('/who5')}
      />
    );
  }

  const latest = assessments[assessments.length - 1];
  const times = assessments.map((a) => new Date(a.createdAt).getTime());
  const span = times[times.length - 1] - times[0];
  const tOf = (time: number) => (span > 0 ? (time - times[0]) / span : 0.5);

  const points: ChartPoint[] = assessments.map((a, index) => ({
    key: String(a.id),
    t: tOf(times[index]),
    value: a.score,
    accessibilityLabel: `Lihat hasil WHO-5 ${formatShortDate(new Date(a.createdAt))}`,
    onPress: () => router.push({ pathname: '/who5/hasil', params: { id: String(a.id) } }),
  }));

  const labelIndexes = Array.from(
    new Set([0, Math.floor((assessments.length - 1) / 2), assessments.length - 1]),
  );
  const xLabels = labelIndexes.map((i) => ({
    t: tOf(times[i]),
    text: formatShortDate(new Date(assessments[i].createdAt)),
  }));

  return (
    <Card style={styles.who5}>
      <View style={styles.who5Head}>
        <Text style={Type.subheading}>Skor WHO-5</Text>
        <Text style={Type.stat}>
          {latest.score}
          <Text style={Type.soft}>/100</Text>
        </Text>
      </View>
      <LineChart height={80} min={0} max={100} plotBottom={64} grid={[]} points={points} xLabels={xLabels} />
      <View style={styles.who5Action}>
        <Button variant="outline" label="Lihat hasil WHO-5" onPress={() => router.push('/who5/hasil')} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  sky: { padding: 12, gap: 10 },
  skyHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 6 },
  average: { ...Type.stat, fontSize: 28, lineHeight: 34 },
  sleepRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 56 },
  bar: { width: 12, borderRadius: Radius.pill, backgroundColor: Ramp.primary[100] },
  barFull: { backgroundColor: Ramp.primary[500] },
  who5: { paddingHorizontal: 0, gap: 8 },
  who5Head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18 },
  who5Action: { paddingHorizontal: 16 },
});
