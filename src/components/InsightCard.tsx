import { StyleSheet, Text, View } from 'react-native';

import { LineIcon, type LineIconName } from '@/components/LineIcon';
import { Card } from '@/components/ui/Card';
import { Radius, Ramp, Tones, Type } from '@/constants/theme';
import type { InsightCard as Insight } from '@/services/insightService';
import { formatAverage } from '@/utils/format';

const ICONS: Record<string, LineIconName> = {
  Kuliah: 'book',
  Tugas: 'pen',
  Keluarga: 'heart',
  Teman: 'chat',
  Tidur: 'moon',
  Kesehatan: 'leaf',
  Keuangan: 'wallet',
  Coping: 'wind',
};

/** "+1,0 mood", "-0,8 mood" or "0,0 mood". */
const formatDelta = (delta: number) => {
  const text = formatAverage(Math.abs(delta));
  const sign = text === '0,0' ? '' : delta > 0 ? '+' : '-';
  return `${sign}${text} mood`;
};

/** One observed pattern: what it is about, how big the difference is, and the two values. */
export function InsightCard({ insight }: { insight: Insight }) {
  const warm = insight.delta < 0;
  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View style={styles.context}>
          <LineIcon name={ICONS[insight.topic] ?? 'flag'} size={15} />
          <Text style={Type.captionBold}>{`${insight.topic} · ${insight.count}`}</Text>
        </View>
        <View style={[styles.delta, { backgroundColor: warm ? Tones.yellow : Tones.blue }]}>
          <Text style={styles.deltaText}>{formatDelta(insight.delta)}</Text>
        </View>
      </View>

      <Text style={Type.subheading}>{insight.title}</Text>

      <View style={styles.bars}>
        {insight.bars.map((bar, index) => (
          <View
            key={bar.label}
            style={styles.barRow}
            accessible
            accessibilityLabel={`${bar.label}: ${formatAverage(bar.value)} dari 5`}>
            <Text style={styles.barLabel}>{bar.label}</Text>
            <View style={styles.track}>
              {/* The first bar is the one the card is about; the second is what it is compared with. */}
              <View
                style={[
                  styles.fill,
                  { width: `${(bar.value / 5) * 100}%` },
                  { backgroundColor: index > 0 ? Ramp.neutral[500] : warm ? Ramp.secondary[300] : Ramp.primary[500] },
                ]}
              />
            </View>
            <Text style={styles.barValue}>{formatAverage(bar.value)}</Text>
          </View>
        ))}
      </View>

      <Text style={Type.caption}>{insight.footnote}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, gap: 12 },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  context: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: Tones.blueSoft,
  },
  delta: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill },
  deltaText: { ...Type.captionBold, fontVariant: ['tabular-nums'] },
  bars: { gap: 8 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barLabel: { ...Type.caption, width: 76 },
  track: { flex: 1, height: 10, borderRadius: Radius.pill, backgroundColor: Ramp.neutral[200], overflow: 'hidden' },
  fill: { height: '100%', borderRadius: Radius.pill },
  barValue: { ...Type.captionBold, minWidth: 26, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
