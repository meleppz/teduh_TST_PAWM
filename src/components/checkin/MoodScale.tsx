import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { MoodCloud } from '@/components/MoodCloud';
import { Tap } from '@/components/ui/Tap';
import { Motion } from '@/constants/motion';
import { Palette, Radius, Raised, Resting, Surface, Tones, Type } from '@/constants/theme';
import { MOODS, type MoodValue } from '@/data/labels';

type Props = {
  value: MoodValue | null;
  /** Omit for the read-only variant, which is flat. */
  onChange?: (value: MoodValue) => void;
  /** Mark the chosen cloud. Defaults to true when the scale is interactive. */
  highlight?: boolean;
};

/** The five moods, each a cloud with its own colour and face, so the scale reads at a glance. */
export function MoodScale({ value, onChange, highlight = !!onChange }: Props) {
  return (
    <View
      style={[styles.card, onChange ? styles.interactive : styles.readOnly]}
      accessibilityRole={onChange ? 'radiogroup' : undefined}>
      {MOODS.map((mood) => {
        const selected = value === mood.value && highlight;
        return (
          <Tap
            key={mood.value}
            depth={0.92}
            disabled={!onChange}
            accessibilityRole={onChange ? 'radio' : undefined}
            accessibilityLabel={`${mood.value}, ${mood.label}`}
            accessibilityState={{ selected: value === mood.value, checked: value === mood.value }}
            onPress={() => onChange?.(mood.value)}
            style={styles.tile}>
            <MoodFace mood={mood.value} label={mood.label} selected={selected} />
          </Tap>
        );
      })}
    </View>
  );
}

/** The chosen cloud grows a little while its frame fades in; nothing around it moves. */
function MoodFace({ mood, label, selected }: { mood: MoodValue; label: string; selected: boolean }) {
  const grown = useSharedValue(selected ? 1 : 0);
  const shown = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    grown.set(withSpring(selected ? 1 : 0, Motion.spring));
    shown.set(withTiming(selected ? 1 : 0, { duration: Motion.change, easing: Motion.easeOut }));
  }, [selected, grown, shown]);

  const frame = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const cloud = useAnimatedStyle(() => ({ transform: [{ scale: 0.84 + 0.16 * grown.get() }] }));

  return (
    <>
      <Animated.View style={[styles.selected, frame]} />
      <Animated.View style={[styles.cloud, cloud]}>
        <MoodCloud mood={mood} width={50} />
      </Animated.View>
      <Text style={selected ? Type.captionBold : Type.caption}>{label}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    padding: 8,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Surface.rim,
  },
  interactive: { ...Raised, backgroundColor: Palette.surface },
  readOnly: { ...Resting, backgroundColor: Surface.glass },
  tile: {
    flex: 1,
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    paddingVertical: 8,
    borderRadius: Radius.md,
  },
  selected: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    borderRadius: Radius.md,
    borderWidth: 2,
    borderColor: Palette.primary,
    backgroundColor: Tones.blueSoft,
  },
  cloud: { transformOrigin: 'bottom' },
});
