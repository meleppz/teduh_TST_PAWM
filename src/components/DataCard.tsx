import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { LineIcon, type LineIconName } from '@/components/LineIcon';
import { Mascot, type MascotName } from '@/components/Mascot';
import { Card } from '@/components/ui/Card';
import { Tap } from '@/components/ui/Tap';
import { Palette, Radius, Tones, Type } from '@/constants/theme';

type Props = {
  icon: LineIconName;
  /** Where the number comes from, such as "TidurKu · Bandung". */
  source: string;
  /** The number itself, such as "Skor 76". */
  highlight: string;
  title: string;
  body: string;
  /** What the number is based on. */
  footnote: string;
  mascot: MascotName;
  /** Links at the bottom, next to the mascot. */
  children?: ReactNode;
};

/** A number from another app about the user's city, with what it may mean. */
export function DataCard({ icon, source, highlight, title, body, footnote, mascot, children }: Props) {
  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View style={styles.source}>
          <LineIcon name={icon} size={15} />
          <Text style={Type.captionBold}>{source}</Text>
        </View>
        <View style={styles.highlight}>
          <Text style={styles.highlightText}>{highlight}</Text>
        </View>
      </View>

      <Text style={Type.subheading}>{title}</Text>
      <Text style={Type.body}>{body}</Text>

      {/* The mascot sits below the text, so the text keeps the full width. */}
      <View style={styles.bottom}>
        <View style={styles.notes}>
          {children}
          <Text style={Type.caption}>{footnote}</Text>
        </View>
        <Mascot name={mascot} width={56} />
      </View>
    </Card>
  );
}

/** A quiet text link inside a card. */
export function CardLink({ label, onPress, quiet }: { label: string; onPress: () => void; quiet?: boolean }) {
  return (
    <Tap accessibilityRole="link" accessibilityLabel={label} onPress={onPress} style={styles.link}>
      <Text style={quiet ? Type.captionBold : styles.linkText}>{quiet ? label : `${label} →`}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, gap: 10 },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
    backgroundColor: Tones.blueSoft,
  },
  highlight: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.pill, backgroundColor: Tones.blue },
  highlightText: { ...Type.captionBold, fontVariant: ['tabular-nums'] },
  bottom: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  notes: { flex: 1, gap: 2 },
  link: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' },
  linkText: { ...Type.bodyBold, color: Palette.primary },
});
