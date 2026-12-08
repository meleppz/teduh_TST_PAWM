import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Palette, Ramp } from '@/constants/theme';

type Props = {
  value: number;
  max: number;
  /** Outer size; the ring has a thick rounded stroke. */
  size?: number;
  stroke?: number;
  accessibilityLabel?: string;
  /** Shown in the middle of the ring, such as the number itself. */
  children?: ReactNode;
};

/** Circular progress, starting at the top and running clockwise. */
export function ProgressRing({ value, max, size = 144, stroke = 14, accessibilityLabel, children }: Props) {
  const radius = size / 2 - stroke / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;

  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max, now: value }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={Ramp.primary[100]} strokeWidth={stroke} fill="none" />
        {ratio > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={Palette.primary}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference * ratio} ${circumference}`}
            rotation={-90}
            originX={size / 2}
            originY={size / 2}
            fill="none"
          />
        ) : null}
      </Svg>
      {children ? <View style={styles.middle}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
