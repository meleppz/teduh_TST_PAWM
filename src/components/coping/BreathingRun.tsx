import { useEffect, useReducer, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { Button } from '@/components/Button';
import { Haven } from '@/components/haven/Haven';
import { layout, Pill } from '@/components/ui/parts';
import { Motion } from '@/constants/motion';
import { Radius, Ramp, Type } from '@/constants/theme';
import type { BreathingPhase, CopingTechnique } from '@/data/copingSeed';

const PHASE_COPY: Record<BreathingPhase['key'], { short: string; title: string; caption: string }> = {
  inhale: { short: 'Tarik', title: 'Tarik napas', caption: 'Tarik napas perlahan lewat hidung.' },
  hold: { short: 'Tahan', title: 'Tahan sebentar', caption: 'Tahan senyamannya. Nggak perlu dipaksakan.' },
  exhale: { short: 'Embus', title: 'Embuskan pelan', caption: 'Lepaskan napas perlahan lewat mulut.' },
};

/** Diameter of the soft glow behind Haven. */
const AURA = 290;

type State = { round: number; phase: number; remaining: number; finished: boolean };

type Breathing = NonNullable<CopingTechnique['breathing']>;

function reducer(breathing: Breathing) {
  return (state: State): State => {
    if (state.finished) return state;
    if (state.remaining > 1) return { ...state, remaining: state.remaining - 1 };
    const nextPhase = state.phase + 1;
    if (nextPhase < breathing.phases.length) {
      return { ...state, phase: nextPhase, remaining: breathing.phases[nextPhase].seconds };
    }
    const nextRound = state.round + 1;
    if (nextRound < breathing.rounds) {
      return { round: nextRound, phase: 0, remaining: breathing.phases[0].seconds, finished: false };
    }
    return { ...state, remaining: 0, finished: true };
  };
}

type Props = {
  technique: CopingTechnique & { breathing: Breathing };
  paused: boolean;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
  onFinish: () => void;
};

/** Timed breathing guide (4-7-8 and slow 5-5): Haven breathes along, so you can follow it. */
export function BreathingRun({ technique, paused, onPause, onResume, onCancel, onFinish }: Props) {
  const { breathing } = technique;
  const [state, tick] = useReducer(reducer(breathing), {
    round: 0,
    phase: 0,
    remaining: breathing.phases[0].seconds,
    finished: false,
  });
  const reduced = useReducedMotion();
  /** 0 = breathed out, 1 = full. */
  const breath = useSharedValue(0);
  const hover = useSharedValue(0);
  const remainingRef = useRef(state.remaining);

  useEffect(() => {
    remainingRef.current = state.remaining;
  });

  // One tick per second while running.
  useEffect(() => {
    if (paused || state.finished) return;
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [paused, state.finished]);

  useEffect(() => {
    if (state.finished) onFinish();
  }, [state.finished, onFinish]);

  // Haven fills up while inhaling, stays full while holding and empties while exhaling.
  const phase = breathing.phases[state.phase];
  useEffect(() => {
    if (paused || state.finished || phase.key === 'hold') return;
    breath.set(
      withTiming(phase.key === 'inhale' ? 1 : 0, {
        duration: remainingRef.current * 1000,
        easing: Motion.easeBreath,
        // With reduced motion Haven stays put; only the glow still fades along.
        reduceMotion: ReduceMotion.Never,
      }),
    );
    return () => cancelAnimation(breath);
  }, [state.round, state.phase, paused, state.finished, phase.key, breath]);

  // Holding feels weightless: a small slow hover.
  const holding = phase.key === 'hold' && !paused && !state.finished;
  useEffect(() => {
    if (!holding || reduced) {
      hover.set(withTiming(0, { duration: 600, easing: Motion.easeBreath }));
      return;
    }
    hover.set(withRepeat(withTiming(1, { duration: 1800, easing: Motion.easeBreath }), -1, true));
    return () => cancelAnimation(hover);
  }, [holding, reduced, hover]);

  const hoverStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -7 * hover.get() }] }));
  const auraStyle = useAnimatedStyle(() => ({
    opacity: 0.3 + 0.55 * breath.get() + 0.15 * hover.get(),
    transform: [{ scale: reduced ? 1 : 0.76 + 0.24 * breath.get() + 0.04 * hover.get() }],
  }));

  const copy = PHASE_COPY[phase.key];

  return (
    <>
      <Pill
        label={paused ? 'Sesi dijeda' : `${technique.name} · putaran ${state.round + 1} dari ${breathing.rounds}`}
      />
      <Text accessibilityRole="header" style={[Type.title, layout.centerText]}>
        {paused ? 'Ambil waktumu' : copy.title}
      </Text>

      <View style={styles.stage}>
        <Animated.View style={[styles.aura, auraStyle]}>
          <Svg width={AURA} height={AURA}>
            <Defs>
              <RadialGradient id="aura" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={Ramp.primary[300]} stopOpacity={0.75} />
                <Stop offset="0.6" stopColor={Ramp.primary[200]} stopOpacity={0.45} />
                <Stop offset="1" stopColor={Ramp.primary[100]} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={AURA / 2} cy={AURA / 2} r={AURA / 2} fill="url(#aura)" />
          </Svg>
        </Animated.View>
        <Animated.View style={hoverStyle}>
          <Haven pose="breathe" width={190} idle={false} breath={breath} mouth={phase.key === 'exhale' ? 'o' : 'tiny'} />
        </Animated.View>
      </View>

      <Text
        accessibilityLiveRegion={paused ? 'polite' : 'none'}
        style={paused ? [Type.heading, layout.centerText] : styles.count}>
        {paused ? 'Timer berhenti' : state.remaining}
        {paused ? null : <Text style={Type.soft}> detik</Text>}
      </Text>

      <View style={styles.track}>
        {breathing.phases.map((item, index) => (
          <View key={`${item.key}-${index}`} style={[styles.phase, { flex: item.seconds }]}>
            <View style={[styles.bar, index <= state.phase && styles.barOn]} />
            <Text style={index === state.phase ? Type.captionBold : Type.caption}>
              {`${PHASE_COPY[item.key].short} ${item.seconds}`}
            </Text>
          </View>
        ))}
      </View>

      <Text style={[Type.bodyLg, layout.centerText]}>{paused ? 'Lanjut saat kamu siap.' : copy.caption}</Text>

      {paused ? (
        <Button label="Lanjutkan sesi" onPress={onResume} />
      ) : (
        <Button variant="outline" label="Jeda" onPress={onPause} />
      )}
      <Button variant="outline" label="Batalkan sesi" onPress={onCancel} />
    </>
  );
}

const styles = StyleSheet.create({
  // Fixed box so the screen does not jump while the cloud grows and shrinks.
  stage: { alignSelf: 'stretch', height: 264, alignItems: 'center', justifyContent: 'center' },
  aura: { position: 'absolute', width: AURA, height: AURA, borderRadius: Radius.pill },
  count: { ...Type.stat, fontSize: 52, lineHeight: 62, textAlign: 'center' },
  track: { flexDirection: 'row', gap: 6, alignSelf: 'stretch' },
  phase: { alignItems: 'center', gap: 4 },
  bar: { alignSelf: 'stretch', height: 8, borderRadius: Radius.pill, backgroundColor: Ramp.primary[100] },
  barOn: { backgroundColor: Ramp.primary[500] },
});
