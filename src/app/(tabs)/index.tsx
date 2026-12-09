import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { InfoCard } from '@/components/InfoCard';
import { LineIcon } from '@/components/LineIcon';
import { Mascot, type MascotName } from '@/components/Mascot';
import { MoodCloud } from '@/components/MoodCloud';
import { SleepDuration } from '@/components/SleepDuration';
import { useTabSpace } from '@/components/TabBar';
import { WeatherCard } from '@/components/WeatherCard';
import { Card } from '@/components/ui/Card';
import { Hero, layout } from '@/components/ui/parts';
import { Screen, skyForMood } from '@/components/ui/Screen';
import { Palette, Radius, Tones, Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { MOOD_HEADLINES, MOODS } from '@/data/labels';
import { mascotForMood } from '@/data/mascot';
import { useHomeData, type HomeData } from '@/hooks/use-home-data';
import { useSleepNights } from '@/hooks/use-sleep';
import { backfillDays } from '@/services/moodService';
import { addDays, formatDateId, formatShortDate, formatTimeId, localDay, parseDay, partOfDay } from '@/utils/date';
import { fillDay, openCheckInOfDay } from '@/utils/openDay';

const SHORT_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

export default function BerandaScreen() {
  const { displayName } = useAuth();
  const data = useHomeData();
  const nights = useSleepNights();
  const space = useTabSpace();
  const now = new Date();
  const { loading, todayEntry } = data;
  const time = partOfDay(now);

  // The mascot greets you until today's mood says otherwise; then it keeps you company.
  const face: MascotName = todayEntry ? mascotForMood(todayEntry.mood) : time === 'malam' ? 'sleep' : 'wave';
  const night = nights[nights.length - 1];

  return (
    <Screen sky={todayEntry ? skyForMood(todayEntry.mood) : 'morning'} edges={['top']}>
      <ScrollView contentContainerStyle={[layout.content, styles.content, { paddingBottom: space }]}>
        <Hero
          big
          overline={formatDateId(now)}
          title={displayName ? `${capital(time)},\n${displayName}.` : `Selamat\n${time}.`}
          subtitle="Gimana langit hatimu hari ini?"
          mascot={face}
          width={150}
        />

        <Button label={todayEntry ? 'Check-in lagi' : 'Check-in sekarang'} onPress={() => router.push('/checkin')} />
        {!loading && !todayEntry ? (
          <Text style={[Type.soft, layout.centerText]}>Nggak perlu menunggu hari yang sempurna.</Text>
        ) : null}

        {todayEntry ? (
          <InfoCard
            tone="white"
            title={MOOD_HEADLINES[todayEntry.mood]}
            body={[...todayEntry.emotions, ...todayEntry.contexts, formatTimeId(new Date(todayEntry.createdAt))].join(', ')}
            art={<MoodCloud mood={todayEntry.mood} width={52} />}
            onPress={() => router.push({ pathname: '/checkin/[id]', params: { id: String(todayEntry.id) } })}
          />
        ) : null}

        {data.showSupport ? (
          <InfoCard
            tone="yellow"
            title="Minggu ini terasa berat?"
            body="Mau ngobrol dengan profesional? Kamu nggak harus menghadapi semuanya sendiri."
            actionLabel="Cari dukungan"
            onAction={() => router.push('/krisis')}
          />
        ) : null}

        <WeekStrip now={now} week={data.week} />

        <View style={layout.bento}>
          <Card style={layout.tile}>
            <Text style={Type.subheading}>Memberi ruang</Text>
            <Text style={Type.stat}>
              {data.activeDays}
              <Text style={Type.bodyBold}> hari</Text>
            </Text>
            <Text style={Type.soft}>dalam 30 hari terakhir. Bolong juga nggak apa-apa.</Text>
          </Card>
          {night ? (
            <Card fill={Tones.blue} style={layout.tile} onPress={() => router.push('/wawasan')}>
              <View style={styles.tileTitle}>
                <LineIcon name="moon" size={18} />
                <Text style={Type.subheading}>Tidur</Text>
              </View>
              <SleepDuration minutes={night.minutes} />
              <Text style={Type.soft}>
                {night.day === localDay(now) ? 'semalam' : formatShortDate(parseDay(night.day))}
              </Text>
              <Mascot name="sleep" width={64} style={styles.corner} />
            </Card>
          ) : (
            <Card style={layout.tile} onPress={() => router.push('/jurnal')}>
              <Text style={Type.subheading}>Jurnal</Text>
              <Mascot name="write" width={76} />
              <Text style={Type.soft}>Tulis satu hal kecil.</Text>
            </Card>
          )}
        </View>

        <TechniqueCard data={data} />

        <WeatherCard hideWhenUnavailable />

        {data.insight?.status === 'ready' && data.insight.cards[0] ? (
          <InfoCard
            tone="white"
            title={data.insight.cards[0].title}
            body="Terlihat dari catatanmu. Bukan diagnosis."
            onPress={() => router.push('/wawasan')}
          />
        ) : null}

        {data.who5Due ? (
          <InfoCard
            tone="blueSoft"
            title="Waktunya menyapa diri"
            body="WHO-5 sudah bisa diisi lagi. Luangkan sekitar 2 menit."
            actionLabel="Isi WHO-5"
            onAction={() => router.push('/who5')}
          />
        ) : null}
      </ScrollView>
    </Screen>
  );
}

/** The last seven days as clouds. A missed day can be filled in from here. */
function WeekStrip({ now, week }: { now: Date; week: Record<string, number> }) {
  const fillable = new Set(backfillDays(now));
  const days = Array.from({ length: 7 }, (_, i) => addDays(now, i - 6));

  return (
    <Card style={styles.week}>
      {days.map((date) => {
        const day = localDay(date);
        const average = week[day];
        const today = day === localDay(now);
        const canFill = average === undefined && (today || fillable.has(day));
        const mood = average === undefined ? undefined : MOODS[Math.round(average) - 1]?.label;
        return (
          <Pressable
            key={day}
            disabled={average === undefined && !canFill}
            accessibilityRole="button"
            accessibilityLabel={`${formatShortDate(date)}, ${mood ?? (canFill ? 'isi check-in' : 'kosong')}`}
            onPress={() => {
              if (average !== undefined) void openCheckInOfDay(day);
              else if (today) router.push('/checkin');
              else fillDay(day);
            }}
            style={[styles.day, today && styles.today]}>
            <MoodCloud mood={average} width={34} fillable={canFill} />
            <Text style={today ? Type.captionBold : Type.caption}>{SHORT_DAYS[date.getDay()]}</Text>
          </Pressable>
        );
      })}
    </Card>
  );
}

function TechniqueCard({ data }: { data: HomeData }) {
  const { technique } = data;
  const open = () => {
    if (technique.kind === 'journal') router.push('/jurnal');
    else router.push({ pathname: '/coping/[id]', params: { id: technique.id } });
  };

  return (
    <Card fill={Tones.yellow} onPress={open}>
      <View style={layout.row}>
        <View style={layout.flex}>
          <Text style={Type.subheading}>{technique.name}</Text>
          <Text style={Type.soft}>{`${technique.minutes} menit. ${technique.description}`}</Text>
        </View>
        <View style={styles.round}>
          {technique.breathing ? <LineIcon name="wind" /> : <Icon name="heart" size={22} />}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 12 },
  week: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 6, paddingVertical: 8 },
  day: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: Radius.pill },
  today: { backgroundColor: Tones.blue },
  tileTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  corner: { position: 'absolute', right: 4, bottom: 2 },
  round: {
    width: 46,
    height: 46,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.surface,
  },
});
