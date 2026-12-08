import { StyleSheet, Text } from 'react-native';

import { Tap } from '@/components/ui/Tap';
import { Palette, Radius, Surface, Type } from '@/constants/theme';

type Props = {
  label: string;
  selected: boolean;
  /** Omit for a read-only chip. */
  onPress?: () => void;
};

export function Chip({ label, selected, onPress }: Props) {
  return (
    <Tap
      depth={0.94}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      style={[styles.chip, selected && styles.selected]}>
      <Text style={[selected ? Type.bodyBold : Type.body, selected && styles.labelSelected]}>{label}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: Surface.hairline,
    borderRadius: Radius.pill,
    backgroundColor: Palette.surface,
  },
  selected: { backgroundColor: Palette.text },
  labelSelected: { color: Palette.onPrimary },
});
