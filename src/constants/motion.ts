import { Easing } from 'react-native-reanimated';

/**
 * Motion, one set of rules for the whole app: calm, short and soft. Taps answer quickly, things that
 * arrive ease out, and the only loops are slow breaths of the mascot.
 */
export const Motion = {
  /** Feedback to a finger. */
  tap: 160,
  /** Something changing in place: a sky, a reply, a switch. */
  change: 240,
  /** Content arriving on a screen. */
  enter: 360,
  /** One round of an idle loop. */
  idle: 4200,
  easeOut: Easing.out(Easing.cubic),
  /** Slow in and slow out, for loops and breathing. */
  easeBreath: Easing.inOut(Easing.sin),
  /** Settles with next to no bounce. */
  spring: { damping: 22, stiffness: 190, mass: 0.9 },
} as const;
