import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Card } from '@/components/ui/Card';
import { Motion } from '@/constants/motion';
import { Palette, Radius, Ramp, Type } from '@/constants/theme';
import { ENERGY_LEVELS } from '@/data/labels';

type Props = {
  value: number | null;
  /** Tapping the chosen level again clears it, because energy is optional. */
  onChange: (value: number | null) => void;
};

/** Energy as a bar that fills up from "habis" to "penuh". */
export function EnergyPicker({ value, onChange }: Props) {
  return (
    <Card style={styles.card}>
      <Text style={Type.subheading}>Tenagamu</Text>
      <View style={styles.row}>
        {ENERGY_LEVELS.map((level) => (
          <Pressable
            key={level}
            accessibilityRole="button"
            accessibilityLabel={`Energi ${level} dari 5`}
            accessibilityState={{ selected: value === level }}
            onPress={() => onChange(value === level ? null : level)}
            style={styles.hit}>
            <Segment filled={value !== null && level <= value} delay={(level - 1) * 35} />
          </Pressable>
        ))}
      </View>
      <View style={styles.ends}>
        <Text style={Type.soft}>Habis tenaga</Text>
        <Text style={Type.soft}>Penuh energi</Text>
      </View>
    </Card>
  );
}

function Segment({ filled, delay }: { filled: boolean; delay: number }) {
  const value = useSharedValue(filled ? 1 : 0);
  useEffect(() => {
    value.set(withDelay(delay, withTiming(filled ? 1 : 0, { duration: Motion.tap, easing: Motion.easeOut })));
  }, [filled, delay, value]);
  const fill = useAnimatedStyle(() => ({ opacity: value.get() }));

  return (
    <View style={styles.segment}>
      <Animated.View style={[styles.filled, fill]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, gap: 2 },
  row: { flexDirection: 'row', gap: 6 },
  // Taller than the bar, so each segment is easy to hit.
  hit: { flex: 1, height: 44, justifyContent: 'center' },
  segment: { height: 20, borderRadius: Radius.pill, overflow: 'hidden', backgroundColor: Palette.border },
  filled: { height: '100%', backgroundColor: Ramp.primary[500] },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
});
