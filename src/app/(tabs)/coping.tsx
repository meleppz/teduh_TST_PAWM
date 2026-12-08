import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/checkin/Chip';
import { InfoCard } from '@/components/InfoCard';
import { LineIcon, type LineIconName } from '@/components/LineIcon';
import { Mascot } from '@/components/Mascot';
import { useTabSpace } from '@/components/TabBar';
import { Card } from '@/components/ui/Card';
import { Hero, layout } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Radius, Tones, Type, type Tone } from '@/constants/theme';
import { COPING_EMOTIONS, COPING_TECHNIQUES, type CopingTechnique } from '@/data/copingSeed';
import { mascotForEmotion } from '@/data/mascot';
import { getRecommendation, type CopingRecommendation } from '@/services/copingService';
import { getLatestEntry } from '@/services/moodService';

const DEFAULT_RECOMMENDATION: CopingRecommendation = {
  techniques: COPING_TECHNIQUES,
  sessionCount: 0,
};

/** Each technique keeps its own colour, so it is easy to spot when the order changes. */
const TECHNIQUE_TONES: Record<string, Tone> = {
  'napas-478': 'blue',
  'kembali-ke-sekitar': 'yellowSoft',
  'tulis-lalu-lepaskan': 'blueSoft',
  'relaksasi-otot': 'blue',
  'napas-pelan': 'yellowSoft',
  'satu-langkah-kecil': 'blueSoft',
  'jeda-untuk-diri': 'blue',
  'periksa-pikiran': 'yellowSoft',
  'sapa-satu-orang': 'blueSoft',
  'redakan-amarah': 'blue',
};

const TECHNIQUE_ICONS: Record<string, LineIconName> = {
  'napas-478': 'wind',
  'kembali-ke-sekitar': 'eye',
  'tulis-lalu-lepaskan': 'pen',
  'relaksasi-otot': 'leaf',
  'napas-pelan': 'wind',
  'satu-langkah-kecil': 'flag',
  'jeda-untuk-diri': 'heart',
  'periksa-pikiran': 'search',
  'sapa-satu-orang': 'chat',
  'redakan-amarah': 'drop',
};

/** How long an exercise takes, as a small pill with a clock. */
function Duration({ minutes }: { minutes: number }) {
  return (
    <View style={styles.duration}>
      <LineIcon name="clock" size={14} />
      <Text style={Type.captionBold}>{`${minutes} menit`}</Text>
    </View>
  );
}

export default function CopingScreen() {
  const [emotion, setEmotion] = useState<string | null>(null);
  const [recommendation, setRecommendation] = useState<CopingRecommendation>(DEFAULT_RECOMMENDATION);
  const userPicked = useRef(false);
  const space = useTabSpace();

  // Start from the emotion of the latest check-in, unless the user already chose one.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getLatestEntry()
        .then((entry) => {
          if (!active || userPicked.current || !entry) return;
          const match = entry.emotions.find((e) =>
            (COPING_EMOTIONS as readonly string[]).includes(e),
          );
          if (match) setEmotion(match);
        })
        .catch((error) => console.warn('Gagal memuat check-in terakhir', error));
      return () => {
        active = false;
      };
    }, []),
  );

  useEffect(() => {
    let active = true;
    getRecommendation(emotion)
      .then((result) => active && setRecommendation(result))
      .catch((error) => {
        console.warn('Gagal memuat rekomendasi coping', error);
        if (active) setRecommendation(DEFAULT_RECOMMENDATION);
      });
    return () => {
      active = false;
    };
  }, [emotion]);

  const open = (technique: CopingTechnique) => {
    if (technique.kind === 'journal') {
      router.push('/jurnal');
      return;
    }
    router.push({
      pathname: '/coping/[id]',
      params: { id: technique.id, ...(emotion ? { emotion } : {}) },
    });
  };

  const personalised = recommendation.sessionCount > 0;
  const [first, ...others] = recommendation.techniques;
  // The rest of the catalog sits in rows of two.
  const rows = others.reduce<CopingTechnique[][]>((result, technique, index) => {
    if (index % 2 === 0) result.push([technique]);
    else result[result.length - 1].push(technique);
    return result;
  }, []);

  return (
    <Screen sky="calm" edges={['top']}>
      <ScrollView contentContainerStyle={[layout.content, styles.content, { paddingBottom: space }]}>
        <Hero
          title="Lagi ngerasa apa?"
          subtitle="Pilih yang paling dekat dengan perasaanmu."
          mascot={mascotForEmotion(emotion)}
          width={116}
          pop
        />

        <View style={layout.chips}>
          {COPING_EMOTIONS.map((item) => (
            <Chip
              key={item}
              label={item}
              selected={emotion === item}
              onPress={() => {
                userPicked.current = true;
                setEmotion(emotion === item ? null : item);
              }}
            />
          ))}
        </View>

        <InfoCard
          tone="yellow"
          title="Mau cerita sedikit?"
          body="Tulis yang lagi kamu rasakan, lalu dapat saran satu latihan."
          actionLabel="Mulai cerita"
          onAction={() =>
            router.push({ pathname: '/coping/cerita', params: emotion ? { emotion } : {} })
          }
          art={<Mascot name="company" width={80} />}
        />

        <Text style={layout.section}>
          {personalised ? `Paling membantumu, dari ${recommendation.sessionCount} sesi` : 'Baru mulai? Coba dari sini.'}
        </Text>

        {first ? (
          <Card
            fill={Tones[TECHNIQUE_TONES[first.id] ?? 'blue']}
            onPress={() => open(first)}
            style={styles.featured}>
            <View style={layout.row}>
              <View style={styles.featuredText}>
                <Text style={Type.heading}>{first.name}</Text>
                <Text style={Type.body}>{first.description}</Text>
              </View>
              <Mascot name={first.breathing ? 'breathe' : 'company'} width={96} />
            </View>
            <View style={styles.footer}>
              <Duration minutes={first.minutes} />
              <LineIcon name="chevron" size={18} />
            </View>
          </Card>
        ) : null}

        {rows.map((row) => (
          <View key={row[0].id} style={layout.bento}>
            {row.map((technique) => (
              <Card
                key={technique.id}
                fill={Tones[TECHNIQUE_TONES[technique.id] ?? 'blue']}
                onPress={() => open(technique)}
                style={[layout.tile, styles.tile]}>
                <View style={styles.badge}>
                  <LineIcon name={TECHNIQUE_ICONS[technique.id] ?? 'leaf'} size={21} />
                </View>
                <Text style={Type.subheading}>{technique.name}</Text>
                <Text style={Type.soft}>{technique.description}</Text>
                <View style={[styles.footer, styles.tileFooter]}>
                  <Duration minutes={technique.minutes} />
                  <LineIcon name="chevron" size={18} />
                </View>
              </Card>
            ))}
            {row.length === 1 ? <View style={layout.tile} /> : null}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 16 },
  featured: { padding: 18, gap: 12 },
  featuredText: { flex: 1, gap: 4 },
  tile: { padding: 14, minHeight: 196 },
  badge: {
    width: 40,
    height: 40,
    marginBottom: 4,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.65)',
  },
  footer: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // Pinned to the bottom, so the footers of two neighbouring tiles line up.
  tileFooter: { marginTop: 'auto', paddingTop: 10 },
  duration: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: 'rgba(255,255,255,0.75)',
  },
});
