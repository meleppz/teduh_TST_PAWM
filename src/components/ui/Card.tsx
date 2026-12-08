import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Tap } from '@/components/ui/Tap';
import { Palette, Radius, Raised, Resting, Surface } from '@/constants/theme';

type Props = {
  children: ReactNode;
  /** A soft fill. Without it the card is white (solid when pressable, see-through when not). */
  fill?: string;
  /** Makes the card pressable, which also lifts it. */
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** The one card of the app, used on its own and as a bento tile. */
export function Card({ children, fill, onPress, accessibilityLabel, style }: Props) {
  if (!onPress) {
    return (
      <View style={[styles.card, Resting, { backgroundColor: fill ?? Surface.glass }, style]}>{children}</View>
    );
  }
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[styles.card, { backgroundColor: fill ?? Palette.surface }, Raised, style]}>
      {children}
    </Tap>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    gap: 6,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Surface.rim,
  },
});
