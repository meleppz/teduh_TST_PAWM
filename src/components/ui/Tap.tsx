import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Motion } from '@/constants/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** How small it gets under the finger. Small things dip more than large cards. */
  depth?: number;
};

/** A Pressable that gives way a little under the finger and eases back. */
export function Tap({ style, depth = 0.97, onPressIn, onPressOut, ...props }: Props) {
  const down = useSharedValue(0);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: 1 - (1 - depth) * down.get() }] }));

  return (
    <AnimatedPressable
      {...props}
      onPressIn={(event) => {
        down.set(withTiming(1, { duration: Motion.tap, easing: Motion.easeOut }));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        down.set(withTiming(0, { duration: Motion.change, easing: Motion.easeOut }));
        onPressOut?.(event);
      }}
      style={[style, animated]}
    />
  );
}
