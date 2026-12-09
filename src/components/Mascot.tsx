import { Image } from 'expo-image';
import { useEffect } from 'react';
import { type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Haven, POSES, type PoseName } from '@/components/haven/Haven';
import { ART } from '@/components/haven/parts';
import { Motion } from '@/constants/motion';
import { themeName } from '@/constants/theme';

/** The expressions drawn in Figma, shown as whole pictures. Sizes are the original artboards. */
const DRAWINGS = {
  shining: { source: require('@/assets/mascot/shining.svg'), width: 208, height: 217 },
  hug: { source: require('@/assets/mascot/hug.svg'), width: 175, height: 165 },
  sad: { source: require('@/assets/mascot/sad.svg'), width: 208, height: 217 },
  confused: { source: require('@/assets/mascot/confused.svg'), width: 208, height: 217 },
  angry: { source: require('@/assets/mascot/angry.svg'), width: 176, height: 165 },
} as const;

/** The same drawings in the colours of the Laut theme. */
const LAUT_DRAWINGS = {
  shining: require('@/assets/mascot/laut/shining.svg'),
  hug: require('@/assets/mascot/laut/hug.svg'),
  sad: require('@/assets/mascot/laut/sad.svg'),
  confused: require('@/assets/mascot/laut/confused.svg'),
  angry: require('@/assets/mascot/laut/angry.svg'),
} as const;

export type MascotName = keyof typeof DRAWINGS | PoseName;

const isPose = (name: MascotName): name is PoseName => name in POSES;

type Props = {
  name: MascotName;
  /** Rendered width; the height follows the artwork's proportions. */
  width?: number;
  /** Answer with a small gesture whenever the expression changes. */
  pop?: boolean;
  /** Answer with the same gesture whenever this changes, such as the step of an exercise. */
  react?: unknown;
  /** The `write` pose scribbles while true. */
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** The Teduh cloud, Haven. The large ones float and live a little; small ones in cards stay still. */
export function Mascot({ name, width = 120, pop, react, busy, style }: Props) {
  const reduced = useReducedMotion();
  const alive = !reduced && width >= 100;
  const float = useSharedValue(0);
  const hop = useSharedValue(0);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (!alive) return;
    float.set(withRepeat(withTiming(1, { duration: Motion.idle / 2, easing: Motion.easeBreath }), -1, true));
    return () => cancelAnimation(float);
  }, [alive, float]);

  useEffect(() => {
    if (reduced || (!pop && react === undefined)) return;
    if (name === 'cheer' || name === 'shining') {
      // Good news: one light hop.
      hop.set(withSequence(withTiming(-12, { duration: 220, easing: Motion.easeOut }), withSpring(0, Motion.spring)));
    } else if (name === 'sad') {
      // Heavy news: it sinks a little with you, and comes back slowly.
      hop.set(
        withSequence(
          withTiming(7, { duration: 360, easing: Motion.easeOut }),
          withTiming(0, { duration: 700, easing: Motion.easeBreath }),
        ),
      );
    } else {
      scale.set(0.93);
      scale.set(withSpring(1, Motion.spring));
    }
  }, [name, pop, react, reduced, hop, scale]);

  const animated = useAnimatedStyle(() => ({
    transform: [{ translateY: hop.get() - 5 * float.get() }, { scale: scale.get() }],
  }));

  const art = isPose(name) ? ART : DRAWINGS[name];
  const height = (width * art.height) / art.width;

  return (
    <Animated.View style={[{ width, height }, animated, style]}>
      {isPose(name) ? (
        <Haven pose={name} width={width} idle={width >= 100 || !!busy} busy={busy} />
      ) : (
        <Image
          source={themeName === 'laut' ? LAUT_DRAWINGS[name] : DRAWINGS[name].source}
          style={{ width, height }}
          contentFit="contain"
          accessible={false}
        />
      )}
    </Animated.View>
  );
}
