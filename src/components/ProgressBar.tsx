import { StyleSheet, View } from 'react-native';

import { Palette, Radius, Ramp } from '@/constants/theme';

type Props = {
  value: number;
  max: number;
  accessibilityLabel?: string;
};

/** Rounded progress bar (WHO-5 steps, WHO-5 score, waiting time). */
export function ProgressBar({ value, max, accessibilityLabel }: Props) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max, now: value }}
      style={styles.track}>
      <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    alignSelf: 'stretch',
    height: 10,
    borderRadius: Radius.pill,
    overflow: 'hidden',
    backgroundColor: Ramp.primary[100],
  },
  fill: { height: 10, borderRadius: Radius.pill, backgroundColor: Palette.primary },
});
