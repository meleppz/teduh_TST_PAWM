import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Icon, type IconName } from '@/components/Icon';
import { Tap } from '@/components/ui/Tap';
import { Motion } from '@/constants/motion';
import { Palette, Radius, Raised, Ramp, Surface, Tones, Type, type Tone } from '@/constants/theme';

type Props = {
  icon: IconName;
  title: string;
  subtitle: string;
  /** Colour of the bubble behind the icon. */
  tone?: Tone;
  /** Icon at the right edge, such as a chevron. A switch row draws its own switch instead. */
  trailing?: IconName;
  onPress?: () => void;
  /** Use "switch" with `checked` for the reminder toggles. */
  role?: 'button' | 'switch';
  checked?: boolean;
};

/** A list row: coloured icon bubble, title, a line of detail and an optional trailing icon. */
export function RowCard({
  icon,
  title,
  subtitle,
  tone = 'blue',
  trailing,
  onPress,
  role = 'button',
  checked,
}: Props) {
  return (
    <Tap
      disabled={!onPress}
      accessibilityRole={role}
      accessibilityLabel={`${title}. ${subtitle}`}
      accessibilityState={role === 'switch' ? { checked } : undefined}
      onPress={onPress}
      style={[styles.card, onPress && Raised]}>
      <View style={[styles.bubble, { backgroundColor: Tones[tone] }]}>
        <Icon name={icon} />
      </View>
      <View style={styles.text}>
        <Text style={Type.bodyLgBold}>{title}</Text>
        <Text style={Type.soft}>{subtitle}</Text>
      </View>
      {role === 'switch' ? (
        <Switch on={!!checked} />
      ) : trailing ? (
        <Icon name={trailing} />
      ) : null}
    </Tap>
  );
}

/** The knob slides and the blue fades in. */
function Switch({ on }: { on: boolean }) {
  const value = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    value.set(withTiming(on ? 1 : 0, { duration: Motion.change, easing: Motion.easeOut }));
  }, [on, value]);
  const blue = useAnimatedStyle(() => ({ opacity: value.get() }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: 20 * value.get() }] }));

  return (
    <View style={styles.track}>
      <Animated.View style={[styles.trackOn, blue]} />
      <Animated.View style={[styles.knob, slide]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Surface.rim,
    backgroundColor: Palette.surface,
  },
  bubble: { width: 46, height: 46, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
  track: { width: 50, height: 30, padding: 3, borderRadius: Radius.pill, backgroundColor: Ramp.neutral[400] },
  trackOn: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, borderRadius: Radius.pill, backgroundColor: Palette.primary },
  knob: { width: 24, height: 24, borderRadius: Radius.pill, backgroundColor: Palette.surface },
});
