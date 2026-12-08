import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Tap } from '@/components/ui/Tap';
import { Palette, Radius, Surface, Type } from '@/constants/theme';

/** Large title used at the top of the main tabs. */
export function TabHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.tabHeader}>
      <Text accessibilityRole="header" style={Type.title}>
        {title}
      </Text>
      {right}
    </View>
  );
}

type StackHeaderProps = {
  title: string;
  /** Replaces the default "go back" behaviour (for example to cancel a session). */
  onBack?: () => void;
  /** Something on the right, such as a "+" button or a pill. */
  right?: ReactNode;
};

/** Round back button + title used on pushed screens such as Check-in. */
export function StackHeader({ title, onBack, right }: StackHeaderProps) {
  return (
    <View style={styles.stackHeader}>
      <Tap
        accessibilityRole="button"
        accessibilityLabel="Kembali"
        onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
        depth={0.92}
        style={styles.round}>
        <Icon name="arrow-left" />
      </Tap>
      <Text accessibilityRole="header" numberOfLines={1} style={[Type.subheading, styles.title]}>
        {title}
      </Text>
      {right}
    </View>
  );
}

/** Round icon button for the right side of a StackHeader. */
export function HeaderAction({
  icon,
  label,
  onPress,
}: {
  icon: 'add';
  label: string;
  onPress: () => void;
}) {
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      depth={0.92}
      style={styles.round}>
      <Icon name={icon} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  tabHeader: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
  },
  stackHeader: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 12,
  },
  title: { flex: 1 },
  round: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Surface.hairline,
    backgroundColor: Palette.surface,
  },
});
