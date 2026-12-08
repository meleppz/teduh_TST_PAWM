import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { Tap } from '@/components/ui/Tap';
import { Palette, Radius, Raised, Surface, Type } from '@/constants/theme';

type Variant = 'primary' | 'outline' | 'secondary' | 'danger';

type Props = {
  label: string;
  onPress?: () => void;
  /**
   * primary: full-width blue call to action.
   * outline: full-width quiet button.
   * secondary: compact blue button (used inside cards).
   * danger: full-width red button for destructive confirmations.
   */
  variant?: Variant;
  /** Filled state of an outline button, used for a chosen answer. */
  selected?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Every button is a pill. */
export function Button({ label, onPress, variant = 'primary', selected, disabled, style }: Props) {
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.base, styles[variant], selected && styles.selected, style, disabled && styles.disabled]}>
      <Text style={[styles.label, labelStyles[variant], selected && styles.labelSelected]}>
        {label}
      </Text>
    </Tap>
  );
}

const full = {
  alignSelf: 'stretch',
  minHeight: 52,
  paddingHorizontal: 20,
  paddingVertical: 12,
} as const;

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderRadius: Radius.pill },
  primary: { ...full, ...Raised, backgroundColor: Palette.primary },
  outline: { ...full, borderWidth: 1, borderColor: Surface.hairline, backgroundColor: Palette.surface },
  secondary: {
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: 18,
    paddingVertical: 10,
    backgroundColor: Palette.primary,
  },
  danger: { ...full, backgroundColor: Palette.danger },
  selected: { backgroundColor: Palette.primary },
  disabled: { opacity: 0.45 },
  label: { textAlign: 'center' },
  labelSelected: { color: Palette.onPrimary },
});

const labelStyles = StyleSheet.create({
  primary: { ...Type.bodyLgBold, color: Palette.onPrimary },
  outline: { ...Type.bodyLgBold, color: Palette.text },
  secondary: { ...Type.bodyBold, color: Palette.onPrimary },
  danger: { ...Type.bodyLgBold, color: Palette.onPrimarySoft },
});
