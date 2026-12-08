import Svg, { Circle, Path } from 'react-native-svg';

import { MoodColors, Palette, Ramp } from '@/constants/theme';
import type { MoodValue } from '@/data/labels';

/** The silhouette of the mascot's body: every mood is a little cloud of Haven. */
const BODY =
  'M189.269 149.588C196.276 189.013 151.731 205.613 105.185 199.906C-6.9909 206.131 12.5288 144.4 24.0403 125.206C30.9398 113.702 45.5891 104.055 58.1371 105.494C60.139 85.7812 87.667 78 109.689 78C131.711 78 171.658 88.8938 165.245 129.356C178.258 130.394 186.78 135.581 189.269 149.588Z';

const line = {
  fill: 'none',
  stroke: Palette.text,
  strokeWidth: 8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const dots = (
  <>
    <Circle cx={82} cy={136} r={9} fill={Palette.text} />
    <Circle cx={132} cy={136} r={9} fill={Palette.text} />
  </>
);

function Face({ mood }: { mood: MoodValue }) {
  switch (mood) {
    case 1:
      return (
        <>
          <Path {...line} d="M72 135l17-8M139 135l-17-8" />
          <Path {...line} d="M88 170C97 155 121 155 130 170" />
        </>
      );
    case 2:
      return (
        <>
          {dots}
          <Path {...line} d="M92 168C100 159 114 159 122 168" />
        </>
      );
    case 3:
      return (
        <>
          {dots}
          <Path {...line} d="M92 164h30" />
        </>
      );
    case 4:
      return (
        <>
          {dots}
          <Path {...line} d="M88 158C97 174 119 174 128 158" />
        </>
      );
    case 5:
      return (
        <>
          <Path {...line} d="M70 139C75 127 89 127 94 139M120 139C125 127 139 127 144 139" />
          <Path fill={Palette.text} d="M86 154C88 188 128 188 130 154Z" />
        </>
      );
  }
}

type Props = {
  /** The mood to show; an average such as 3.4 is rounded. Omit for an empty day. */
  mood?: number;
  width?: number;
  /** On an empty day, shows a "+" to invite filling it in. */
  fillable?: boolean;
};

/** Decorative: whatever shows a cloud also names the mood for screen readers. */
export function MoodCloud({ mood, width = 40, fillable }: Props) {
  const value = mood ? (Math.min(5, Math.max(1, Math.round(mood))) as MoodValue) : null;
  return (
    <Svg width={width} height={(width * 144) / 192} viewBox="8 70 192 144">
      {value ? (
        <>
          <Path d={BODY} fill={MoodColors[value].solid} />
          <Face mood={value} />
        </>
      ) : (
        <>
          <Path
            d={BODY}
            fill={Palette.surface}
            fillOpacity={0.6}
            stroke={fillable ? Ramp.primary[400] : Ramp.neutral[400]}
            strokeWidth={6}
            strokeDasharray="12 12"
            strokeLinecap="round"
          />
          {fillable ? <Path {...line} stroke={Palette.primary} strokeWidth={10} d="M108 126v36M90 144h36" /> : null}
        </>
      )}
    </Svg>
  );
}
