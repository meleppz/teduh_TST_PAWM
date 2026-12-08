import { useEffect, useId, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg from 'react-native-svg';

import { ARMS, ART, Body, Cheeks, EYES, MOUTHS, PROPS, Sprout } from '@/components/haven/parts';
import { Motion } from '@/constants/motion';

type Pose = {
  eyes: keyof typeof EYES;
  mouth: keyof typeof MOUTHS;
  arms: keyof typeof ARMS;
  /** How far the sprout droops, in degrees. */
  tilt?: number;
};

export const POSES = {
  wave: { eyes: 'open', mouth: 'open', arms: 'wave' },
  sleep: { eyes: 'closed', mouth: 'tiny', arms: 'together', tilt: 7 },
  breathe: { eyes: 'closed', mouth: 'o', arms: 'together' },
  cheer: { eyes: 'happy', mouth: 'open', arms: 'up' },
  wait: { eyes: 'up', mouth: 'flat', arms: 'together' },
  look: { eyes: 'side', mouth: 'o', arms: 'shade' },
  company: { eyes: 'open', mouth: 'smile', arms: 'together' },
  lock: { eyes: 'open', mouth: 'smile', arms: 'holding' },
  bell: { eyes: 'open', mouth: 'open', arms: 'holding' },
  write: { eyes: 'side', mouth: 'smile', arms: 'holding' },
} satisfies Record<string, Pose>;

export type PoseName = keyof typeof POSES;

/** A value that swings from 0 to 1 and back, slowly, for as long as `active`. */
function useLoop(active: boolean, duration: number) {
  const value = useSharedValue(0);
  useEffect(() => {
    if (!active) {
      value.set(withTiming(0, { duration: Motion.change }));
      return;
    }
    value.set(withRepeat(withTiming(1, { duration: duration / 2, easing: Motion.easeBreath }), -1, true));
    return () => cancelAnimation(value);
  }, [active, duration, value]);
  return value;
}

type Props = {
  pose: PoseName;
  width: number;
  /** Blinking, a swaying sprout and the small gesture of the pose. */
  idle?: boolean;
  /**
   * Breathing, from 0 (breathed out) to 1 (full). While given, the cloud swells, rises and
   * lifts its sprout and arms with it.
   */
  breath?: SharedValue<number>;
  /** Overrides the mouth of the pose. */
  mouth?: keyof typeof MOUTHS;
  /** The pencil scribbles while true (the `write` pose). */
  busy?: boolean;
};

export function Haven({ pose, width, idle = true, breath, mouth, busy }: Props) {
  const reduced = useReducedMotion();
  const alive = idle && !reduced;
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const scale = width / ART.width;
  const height = ART.height * scale;
  const spec: Pose = POSES[pose];
  // To lift them, a breathing cloud starts with its arms hanging.
  const arms = ARMS[breath ? 'breathing' : spec.arms];
  const at = (x: number, y: number) => `${x * scale}px ${y * scale}px`;

  const sway = useLoop(alive, Motion.idle);
  const slow = useLoop(alive, Motion.idle * 1.25);
  const scribble = useLoop(alive && !!busy, 520);
  const blink = useSharedValue(1);
  const wave = useSharedValue(0);

  const blinks = alive && (spec.eyes === 'open' || spec.eyes === 'side' || spec.eyes === 'up');
  useEffect(() => {
    // A new pose must not inherit a half-closed eye.
    blink.set(1);
    if (!blinks) return;
    blink.set(
      withRepeat(
        withSequence(withDelay(3600, withTiming(0.1, { duration: 90 })), withTiming(1, { duration: 130 })),
        -1,
      ),
    );
    return () => cancelAnimation(blink);
  }, [blinks, blink]);

  // A short wave, then a long rest.
  const waves = alive && pose === 'wave';
  useEffect(() => {
    wave.set(0);
    if (!waves) return;
    const swing = (to: number) => withTiming(to, { duration: 240, easing: Motion.easeBreath });
    wave.set(
      withRepeat(withSequence(withDelay(2600, swing(-11)), swing(7), swing(-8), swing(0)), -1),
    );
    return () => cancelAnimation(wave);
  }, [waves, wave]);

  const bodyStyle = useAnimatedStyle(() => {
    const full = breath && !reduced ? breath.get() : 0;
    return { transform: [{ translateY: -14 * full }, { scale: 1 + 0.13 * full }] };
  });
  const sproutStyle = useAnimatedStyle(() => {
    const full = breath && !reduced ? breath.get() : 0;
    return {
      transform: [
        { translateY: -9 * full * scale },
        { rotate: `${(spec.tilt ?? 0) + (sway.get() - 0.5) * (alive ? 8 : 0)}deg` },
        { scale: 1 + 0.1 * full },
      ],
    };
  });
  const lift = pose === 'cheer' ? 7 : 0;
  const leftStyle = useAnimatedStyle(() => {
    const full = breath && !reduced ? breath.get() : 0;
    return { transform: [{ rotate: `${85 * full + lift * sway.get()}deg` }] };
  });
  const rightStyle = useAnimatedStyle(() => {
    const full = breath && !reduced ? breath.get() : 0;
    return { transform: [{ rotate: `${-85 * full - lift * sway.get() + wave.get()}deg` }] };
  });
  const eyesStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: blink.get() }] }));

  const twinkle = useAnimatedStyle(() => ({ opacity: 1 - 0.55 * sway.get(), transform: [{ scale: 1 - 0.06 * sway.get() }] }));
  const twinkleLater = useAnimatedStyle(() => ({ opacity: 0.45 + 0.55 * slow.get() }));
  const drift = useAnimatedStyle(() => ({
    opacity: 1 - 0.5 * slow.get(),
    transform: [{ translateY: -8 * slow.get() * scale }],
  }));
  const swing = useAnimatedStyle(() => ({ transform: [{ rotate: `${(sway.get() - 0.5) * (alive ? 10 : 0)}deg` }] }));
  const writing = useAnimatedStyle(() => ({
    transform: [{ translateX: -5 * scribble.get() * scale }, { translateY: 2 * scribble.get() * scale }],
  }));

  const layer = (children: ReactNode, style?: object, origin?: string) => (
    <Animated.View style={[StyleSheet.absoluteFill, origin ? { transformOrigin: origin } : null, style]}>
      <Svg width={width} height={height} viewBox={`0 0 ${ART.width} ${ART.height}`}>
        {children}
      </Svg>
    </Animated.View>
  );

  const [left, right] = arms.shoulders;

  return (
    <View style={{ width, height }} accessible={false}>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: at(105, 170) }, bodyStyle]}>
        {layer(Sprout, sproutStyle, at(109, 78))}
        {layer(<Body id={id} />)}
        {layer(EYES[spec.eyes], eyesStyle, at(110, 121))}
        {layer(
          <>
            {Cheeks}
            {MOUTHS[mouth ?? spec.mouth]}
          </>,
        )}
        {pose === 'lock' ? layer(PROPS.lock) : null}
        {pose === 'bell' ? layer(PROPS.bell, swing, at(111, 160)) : null}
        {pose === 'write' ? layer(PROPS.book) : null}
        {layer(arms.left, leftStyle, at(left[0], left[1]))}
        {layer(arms.right, rightStyle, at(right[0], right[1]))}
        {pose === 'write' ? layer(PROPS.pencil, writing) : null}
      </Animated.View>
      {pose === 'cheer' ? (
        <>
          {layer(PROPS.stars, twinkle, at(104, 80))}
          {layer(PROPS.moreStars, twinkleLater)}
        </>
      ) : null}
      {pose === 'sleep' ? layer(PROPS.zzz, drift) : null}
      {pose === 'wait' ? layer(PROPS.thinking, twinkleLater) : null}
    </View>
  );
}
