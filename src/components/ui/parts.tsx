import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Mascot, type MascotName } from '@/components/Mascot';
import { Motion } from '@/constants/motion';
import { Palette, Radius, Surface, Type } from '@/constants/theme';

/** Keeps the room for a mascot the same for every expression, so nothing jumps when it changes. */
const stageHeight = (width: number) => Math.round((width * 217) / 208);

/** Heading on the left, the mascot on the right. */
export function Hero({
  title,
  subtitle,
  overline,
  mascot,
  width = 112,
  pop,
  big,
}: {
  title: string;
  subtitle?: string;
  /** A short line above the title, such as the date. */
  overline?: string;
  mascot?: MascotName;
  width?: number;
  pop?: boolean;
  big?: boolean;
}) {
  return (
    <View style={styles.hero}>
      <View style={styles.heroText}>
        {overline ? <Text style={Type.soft}>{overline}</Text> : null}
        <Text accessibilityRole="header" style={big ? Type.hero : Type.title}>
          {title}
        </Text>
        {subtitle ? <Text style={Type.body}>{subtitle}</Text> : null}
      </View>
      {mascot ? (
        <View style={[styles.stage, { height: stageHeight(width) }]}>
          <Mascot name={mascot} width={width} pop={pop} />
        </View>
      ) : null}
    </View>
  );
}

/** A large mascot with a centred message: results, confirmations and empty screens. */
export function CenterHero({
  mascot,
  title,
  body,
  width = 190,
  react,
}: {
  mascot: MascotName;
  title: string;
  body?: string;
  width?: number;
  /** Haven gives a small nod whenever this changes. */
  react?: unknown;
}) {
  return (
    <View style={styles.center}>
      <View style={[styles.stage, { height: stageHeight(width) }]}>
        <Mascot name={mascot} width={width} pop react={react} />
      </View>
      {/* New words fade in; the first ones arrive with the screen. */}
      <Animated.View key={`${title}${body}`} entering={FadeIn.duration(Motion.change)} style={styles.words}>
        <Text accessibilityRole="header" style={[Type.title, styles.centerText]}>
          {title}
        </Text>
        {body ? <Text style={[Type.bodyLg, styles.centerText]}>{body}</Text> : null}
      </Animated.View>
    </View>
  );
}

/** The mascot while something loads. It waits a moment first, so quick loads do not flash. */
export function Loading({ label = 'Sebentar, ya…' }: { label?: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 350);
    return () => clearTimeout(timer);
  }, []);

  if (!visible) return null;
  return (
    <View style={[styles.center, styles.loading]} accessibilityLiveRegion="polite">
      <Mascot name="wait" width={130} />
      <Text style={Type.soft}>{label}</Text>
    </View>
  );
}

/** Buttons pinned under a scrolling screen. */
export function ActionBar({ children }: { children: ReactNode }) {
  return <View style={styles.actionBar}>{children}</View>;
}

/** A small rounded label that only informs. */
export function Pill({ label }: { label: string }) {
  return (
    <View style={styles.pill}>
      <Text style={styles.pillText}>{label}</Text>
    </View>
  );
}

/** Two or three views of the same thing, one chosen. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && styles.segmentOn]}>
            <Text style={[Type.bodyBold, selected && styles.segmentOnText]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A form-level error message. */
export function Notice({ message }: { message: string }) {
  return (
    <View accessibilityLiveRegion="polite" style={styles.notice}>
      <Text style={styles.noticeText}>{message}</Text>
    </View>
  );
}

/** Spacing shared by every screen, so edges line up across the app. */
export const layout = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 28, gap: 12 },
  bento: { flexDirection: 'row', gap: 12, alignItems: 'stretch' },
  tile: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  section: { ...Type.subheading, marginTop: 6, marginLeft: 4 },
  centerText: { textAlign: 'center' },
});

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingVertical: 4 },
  heroText: { flex: 1, gap: 4 },
  center: { alignItems: 'center', gap: 10, paddingVertical: 8 },
  stage: { justifyContent: 'flex-end' },
  words: { alignSelf: 'stretch', alignItems: 'center', gap: 10 },
  centerText: { textAlign: 'center', paddingHorizontal: 8 },
  loading: { flex: 1, justifyContent: 'center' },
  actionBar: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 16, gap: 10 },
  pill: {
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Surface.hairline,
    backgroundColor: Surface.glass,
  },
  pillText: { ...Type.captionBold, fontVariant: ['tabular-nums'] },
  segmented: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: Radius.pill,
    backgroundColor: Surface.glass,
    borderWidth: 1,
    borderColor: Surface.hairline,
  },
  segment: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: Radius.pill },
  segmentOn: { backgroundColor: Palette.text },
  segmentOnText: { color: Palette.onPrimary },
  notice: {
    padding: 14,
    borderRadius: Radius.sm,
    backgroundColor: '#FFF5F5', // Danger/50
    borderWidth: 1.5,
    borderColor: Palette.danger,
  },
  noticeText: { ...Type.bodyBold, color: Palette.error },
});
