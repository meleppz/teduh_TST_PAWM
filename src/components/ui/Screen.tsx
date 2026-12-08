import { useEffect, useId, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  LayoutAnimationConfig,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { Motion } from '@/constants/motion';
import { Palette, Ramp } from '@/constants/theme';

/** One soft light: centre and radius as fractions of the screen, a colour and its strength. */
type Glow = { x: number; y: number; rx: number; ry: number; color: string; opacity: number };

const glow = (x: number, y: number, rx: number, ry: number, color: string, opacity: number): Glow => ({
  x,
  y,
  rx,
  ry,
  color,
  opacity,
});

/** The skies behind the screens, all low tints of the brand blue and yellow. */
const SKIES = {
  /** Main tabs: a blue morning with a little sun. */
  morning: {
    base: Palette.background,
    glows: [
      glow(0.05, 0, 1.1, 0.42, Ramp.primary[200], 0.75),
      glow(0.95, 0.07, 0.65, 0.26, Ramp.secondary[200], 0.85),
    ],
  },
  /** A heavy mood: overcast blue. */
  rain: {
    base: Palette.background,
    glows: [
      glow(0.5, 0.08, 1.2, 0.46, Ramp.primary[300], 0.55),
      glow(0, 0.5, 0.85, 0.3, Ramp.primary[100], 1),
    ],
  },
  /** A light mood or good news: warm yellow. */
  shine: {
    base: Ramp.secondary[50],
    glows: [
      glow(0.5, 0.18, 1.2, 0.48, Ramp.secondary[200], 0.95),
      glow(1, 0.74, 0.85, 0.34, Ramp.primary[100], 0.65),
    ],
  },
  /** Breathing and slowing down. */
  calm: {
    base: Palette.background,
    glows: [
      glow(0.5, 0.36, 1.2, 0.48, Ramp.primary[100], 1),
      glow(1, 0, 0.75, 0.26, Ramp.secondary[100], 1),
    ],
  },
  /** Reading and settings: only a hint of colour at the top. */
  quiet: {
    base: Palette.background,
    glows: [glow(0, 0, 1.15, 0.3, Ramp.primary[100], 0.95), glow(1, 0, 0.55, 0.18, Ramp.secondary[100], 0.8)],
  },
};

export type Sky = keyof typeof SKIES;

/** The sky that matches a mood score; the morning sky while none is chosen. */
export function skyForMood(mood: number | null | undefined): Sky {
  if (!mood) return 'morning';
  if (mood <= 2) return 'rain';
  if (mood === 3) return 'calm';
  return 'shine';
}

function Backdrop({ sky }: { sky: Sky }) {
  const { width, height } = useWindowDimensions();
  // Ids must be unique, because several screens stay mounted at once.
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { base, glows } = SKIES[sky];

  return (
    <View style={[StyleSheet.absoluteFill, styles.backdrop, { backgroundColor: base }]}>
      <Svg width={width} height={height}>
        <Defs>
          {glows.map((g, index) => (
            <RadialGradient key={index} id={`${id}-${index}`} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={g.color} stopOpacity={g.opacity} />
              <Stop offset="1" stopColor={g.color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {glows.map((g, index) => (
          <Ellipse
            key={index}
            cx={width * g.x}
            cy={height * g.y}
            rx={width * g.rx}
            ry={height * g.ry}
            fill={`url(#${id}-${index})`}
          />
        ))}
      </Svg>
    </View>
  );
}

type Props = {
  children: ReactNode;
  sky?: Sky;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
};

/** The base of every screen: a soft sky, then the content inside the safe area. */
export function Screen({ children, sky = 'quiet', edges = ['top', 'bottom'], style }: Props) {
  const reduced = useReducedMotion();
  const arrived = useSharedValue(0);
  useEffect(() => {
    arrived.set(withTiming(1, { duration: Motion.enter, easing: Motion.easeOut }));
  }, [arrived]);
  // The content rises a few points as it appears; the sky behind it stays put.
  const rise = useAnimatedStyle(() => ({
    opacity: arrived.get(),
    transform: [{ translateY: reduced ? 0 : 8 * (1 - arrived.get()) }],
  }));

  return (
    <View style={styles.root}>
      <LayoutAnimationConfig skipEntering>
        {/* A new sky fades in over the old one, which waits underneath until then. */}
        <Animated.View
          key={sky}
          entering={FadeIn.duration(600)}
          exiting={FadeOut.delay(600).duration(1)}
          style={styles.sky}>
          <Backdrop sky={sky} />
        </Animated.View>
      </LayoutAnimationConfig>
      <Animated.View style={[styles.root, rise]}>
        <SafeAreaView style={[styles.root, style]} edges={edges}>
          {children}
        </SafeAreaView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  sky: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, pointerEvents: 'none' },
  backdrop: { overflow: 'hidden', pointerEvents: 'none' },
});
