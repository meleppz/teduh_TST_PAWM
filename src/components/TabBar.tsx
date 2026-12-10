import type { Tabs } from 'expo-router';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { LineIcon } from '@/components/LineIcon';
import { Tap } from '@/components/ui/Tap';
import { Floating, Palette, Radius, Raised, Surface, Tones, Type } from '@/constants/theme';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Beranda', icon: 'home' },
  riwayat: { label: 'Riwayat', icon: 'chart' },
  coping: { label: 'Coping', icon: 'heart' },
  profil: { label: 'Profil', icon: 'profile' },
};

const BAR_HEIGHT = 68;
const HELP_HEIGHT = 44;
const GAP = 10;

const bottomOffset = (inset: number) => Math.max(inset, 12);

/** Tabs that show the help button at the end of their own content, so it never covers a card. */
const HELP_IN_CONTENT = new Set(['riwayat']);

/**
 * Height covered by the floating bar and, unless the screen places it itself, the help button; tab
 * screens pad their content by this.
 */
export function useTabSpace({ floatingHelp = true } = {}): number {
  const insets = useSafeAreaInsets();
  return bottomOffset(insets.bottom) + BAR_HEIGHT + (floatingHelp ? GAP + HELP_HEIGHT : 0) + 16;
}

/** Opens the crisis help (FR-29). */
export function HelpButton({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <Tap
      accessibilityRole="button"
      accessibilityLabel="Butuh bantuan?"
      onPress={() => router.push('/krisis')}
      style={[styles.help, style]}>
      <LineIcon name="help" size={18} />
      <Text style={Type.bodyBold}>Butuh bantuan?</Text>
    </Tap>
  );
}

/**
 * A floating pill with the four tabs and check-in in the middle, and above it the crisis-help
 * button (FR-29), which is on every main screen (see HELP_IN_CONTENT).
 */
export function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const insets = useSafeAreaInsets();

  const items = state.routes.map((route, index) => {
    const tab = TABS[route.name];
    if (!tab) return null;
    const focused = state.index === index;

    const onPress = () => {
      const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigateToTab(route.key);
    };

    return (
      <Tap
        key={route.key}
        accessibilityRole="tab"
        accessibilityLabel={tab.label}
        accessibilityState={{ selected: focused }}
        onPress={onPress}
        depth={0.92}
        style={[styles.item, focused && styles.itemActive]}>
        <Icon name={tab.icon} size={22} />
        <Text style={focused ? styles.labelActive : styles.label}>{tab.label}</Text>
      </Tap>
    );
  });

  return (
    // Laid over the screen. "box-none" lets touches beside the pills reach the content underneath.
    <View style={[styles.container, { paddingBottom: bottomOffset(insets.bottom) }]}>
      {HELP_IN_CONTENT.has(state.routes[state.index].name) ? null : <HelpButton />}

      <View style={styles.bar}>
        {items.slice(0, 2)}
        <Tap
          accessibilityRole="button"
          accessibilityLabel="Check-in"
          onPress={() => router.push('/checkin')}
          depth={0.92}
          style={styles.checkin}>
          <LineIcon name="plus" size={28} width={2.6} color={Palette.onPrimary} />
        </Tap>
        {items.slice(2)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    gap: GAP,
    pointerEvents: 'box-none',
  },
  help: {
    alignSelf: 'flex-end',
    height: HELP_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Surface.hairline,
    backgroundColor: Palette.surface,
    ...Raised,
  },
  bar: {
    height: BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Surface.hairline,
    backgroundColor: Palette.surface,
    boxShadow: Floating.bar,
  },
  item: {
    minWidth: 62,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: Radius.pill,
  },
  itemActive: { backgroundColor: Tones.blue },
  label: { ...Type.caption, fontSize: 11, lineHeight: 14 },
  labelActive: { ...Type.captionBold, fontSize: 11, lineHeight: 14 },
  checkin: {
    width: 54,
    height: 54,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.primary,
    boxShadow: Floating.active,
  },
});
