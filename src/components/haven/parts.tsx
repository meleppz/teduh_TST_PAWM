import { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { Art, Palette, Ramp } from '@/constants/theme';

/** The drawing of Haven, cut into parts so each can move on its own. Artboard: 208 × 217. */
export const ART = { width: 208, height: 217 };

const INK = '#2E3337';
const NAVY = Palette.text;

const BODY =
  'M189.269 149.588C196.276 189.013 151.731 205.613 105.185 199.906C-6.9909 206.131 12.5288 144.4 24.0403 125.206C30.9398 113.702 45.5891 104.055 58.1371 105.494C60.139 85.7812 87.667 78 109.689 78C131.711 78 171.658 88.8938 165.245 129.356C178.258 130.394 186.78 135.581 189.269 149.588Z';

const line = (d: string, color = INK, width = 2.4) => (
  <Path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
);

export const Sprout = (
  <>
    <Circle cx={115} cy={53} r={11} fill={Art.berry} />
    <Path
      d="M106.179 68.3077V78.1538L111.304 80V68.3077C130.339 83.0769 152.804 79.1154 175.5 62.5C141.089 59.4231 124.482 50.1923 111.304 62.5C111.676 53.1797 111.554 46.8077 103.5 42.5C82.2679 33.8846 74.125 45.8462 48.5 36C61.5 51 83.4821 70.7692 106.179 68.3077Z"
      fill={Ramp.secondary[400]}
    />
    <Path
      d="M175.5 62.5C141.089 59.4231 124.482 50.1923 111.304 62.5C109.759 66.15 108.545 67.65 106.179 70V78.15L111.304 80V68.3C130.339 83.08 152.804 79.12 175.5 62.5Z"
      fill={Ramp.secondary[500]}
    />
  </>
);

/** `id` keeps the gradients of two mascots on one screen apart. */
export function Body({ id }: { id: string }) {
  const gradient = (
    key: string,
    [x1, y1, x2, y2]: number[],
    from: string,
    fromOpacity: number,
    to: string,
    toOpacity: number,
  ) => (
    <LinearGradient id={`${id}${key}`} x1={x1} y1={y1} x2={x2} y2={y2} gradientUnits="userSpaceOnUse">
      <Stop offset="0" stopColor={from} stopOpacity={fromOpacity} />
      <Stop offset="1" stopColor={to} stopOpacity={toOpacity} />
    </LinearGradient>
  );
  return (
    <>
      <Defs>
        {gradient('a', [42.5, 66, 206, 220], '#fff', 0, Ramp.primary[400], 0.6)}
        {gradient('b', [59.5, 118, 194, 121], Ramp.primary[300], 0.5, '#fff', 0.6)}
        {gradient('c', [112, 191, 194, 42], Ramp.primary[300], 0.5, '#fff', 0.6)}
        {gradient('d', [217, -1, 61, 206], Ramp.secondary[300], 0.6, '#fff', 0)}
      </Defs>
      <Path d={BODY} fill="#fff" />
      {['a', 'b', 'c', 'd'].map((key) => (
        <Path key={key} d={BODY} fill={`url(#${id}${key})`} />
      ))}
    </>
  );
}

const eye = (x: number, y: number, dx = 0, dy = 0) => (
  <>
    <Circle cx={x} cy={y} r={12} fill="#FFFCF5" />
    <Circle cx={x + dx} cy={y + dy} r={8} fill={INK} />
    <Circle cx={x + dx - 2.6} cy={y + dy - 3} r={2.8} fill="#fff" />
    <Circle cx={x + dx + 3} cy={y + dy + 3} r={1.3} fill="#fff" />
  </>
);

const pair = (dx = 0, dy = 0) => (
  <>
    {eye(95, 121, dx, dy)}
    {eye(126, 122, dx, dy)}
  </>
);

export const EYES = {
  open: pair(),
  up: pair(2, -3),
  side: pair(-3, 0),
  happy: (
    <>
      {line('M84 124C89 114 100 114 105 124', INK, 3.4)}
      {line('M116 125C121 115 132 115 137 125', INK, 3.4)}
    </>
  ),
  closed: (
    <>
      {line('M84 119C89 127 100 127 105 119', INK, 3.2)}
      {line('M116 120C121 128 132 128 137 120', INK, 3.2)}
    </>
  ),
};

export const MOUTHS = {
  open: (
    <>
      <Path d="M97 141.5C100 154 122 154 125 141.5C116 144 106 144 97 141.5Z" fill={INK} />
      <Ellipse cx={111} cy={149} rx={7} ry={2.6} fill="#F7746F" />
    </>
  ),
  smile: line('M102 142C106 149 116 149 120 142'),
  tiny: line('M106 143C108 146 114 146 116 143'),
  o: <Ellipse cx={111} cy={146} rx={5} ry={6} fill={INK} />,
  flat: line('M104 146L118 145'),
};

export const Cheeks = (
  <>
    <Ellipse cx={77} cy={137} rx={8} ry={4.5} fill="#F55651" opacity={0.22} />
    <Ellipse cx={144} cy={138} rx={8} ry={4.5} fill="#F55651" opacity={0.22} />
  </>
);

const hand = (x: number, y: number, angle: number) => (
  <G transform={`translate(${x} ${y}) rotate(${angle})`}>
    {line('M0 0L0 -7M0 0C-5 1 -6 -3 -5 -6M0 0C5 1 6 -3 5 -6', NAVY, 2)}
  </G>
);

const arm = (d: string, x: number, y: number, angle: number) => (
  <>
    {line(d, NAVY, 2)}
    {hand(x, y, angle)}
  </>
);

/** Each pair of arms with the shoulders they turn around. */
export const ARMS = {
  up: {
    left: arm('M65.5 163C40 157 24 140 18 108', 18, 108, -12),
    right: arm('M145 169C172 162 190 142 192 110', 192, 110, 10),
    shoulders: [
      [65.5, 163],
      [145, 169],
    ],
  },
  wave: {
    left: arm('M66 165C52 171 44 180 41 190', 41, 190, 200),
    right: (
      <>
        {arm('M150 160C176 154 188 136 186 112', 186, 112, 24)}
        {line('M198 100C202 106 203 112 201 119M171 98C173 94 176 91 180 89', Ramp.primary[300], 2.4)}
      </>
    ),
    shoulders: [
      [66, 165],
      [150, 160],
    ],
  },
  together: {
    left: arm('M58 160C66 180 90 184 106 176', 106, 176, 62),
    right: arm('M164 161C156 181 132 185 116 176', 116, 176, -62),
    shoulders: [
      [58, 160],
      [164, 161],
    ],
  },
  shade: {
    left: arm('M66 165C52 171 44 180 41 190', 41, 190, 200),
    right: arm('M160 158C182 140 170 106 142 101', 142, 101, -92),
    shoulders: [
      [66, 165],
      [160, 158],
    ],
  },
  down: {
    left: arm('M63 164C50 170 42 180 39 193', 39, 193, 205),
    right: arm('M147 170C161 176 169 185 171 197', 171, 197, 160),
    shoulders: [
      [63, 164],
      [147, 170],
    ],
  },
  /** Hanging at the very sides, so lifting them with a breath is easy to see. */
  breathing: {
    left: arm('M36 162C28 168 23 177 21 188', 21, 188, 200),
    right: arm('M176 164C184 170 189 179 191 190', 191, 190, 160),
    shoulders: [
      [36, 162],
      [176, 164],
    ],
  },
  /** Reaching to something held in front. */
  holding: {
    left: arm('M60 160C60 176 74 184 88 178', 88, 178, 70),
    right: arm('M163 161C163 177 148 185 134 179', 134, 179, -70),
    shoulders: [
      [60, 160],
      [163, 161],
    ],
  },
};

const star = (x: number, y: number, r: number, color: string) => (
  <Path
    d={`M${x} ${y - r}Q${x + r * 0.2} ${y - r * 0.2} ${x + r} ${y}Q${x + r * 0.2} ${y + r * 0.2} ${x} ${y + r}Q${x - r * 0.2} ${y + r * 0.2} ${x - r} ${y}Q${x - r * 0.2} ${y - r * 0.2} ${x} ${y - r}Z`}
    fill={color}
  />
);

const zed = (x: number, y: number, s: number) => line(`M${x} ${y}h${s}l${-s} ${s}h${s}`, Ramp.primary[700], 3);

/** Things around Haven or in its hands. */
export const PROPS = {
  stars: (
    <>
      {star(30, 66, 10, Ramp.secondary[400])}
      {star(184, 70, 10, Ramp.secondary[400])}
      {star(38, 96, 5, Ramp.primary[400])}
    </>
  ),
  moreStars: (
    <>
      {star(192, 38, 7, Ramp.primary[400])}
      {star(150, 24, 6, Ramp.secondary[500])}
    </>
  ),
  zzz: (
    <>
      {zed(163, 86, 9)}
      {zed(178, 66, 13)}
    </>
  ),
  thinking: line(
    'M44 44C36 52 36 66 44 74M178 40C190 48 192 66 182 78M30 36C18 50 18 70 30 82',
    Ramp.primary[300],
    3,
  ),
  lock: (
    <G transform="translate(0 8)">
      {line('M101 166v-7a10 10 0 0 1 20 0v7', Ramp.secondary[600], 5)}
      <Rect x={93} y={164} width={36} height={30} rx={9} fill={Ramp.secondary[300]} />
      <Circle cx={111} cy={177} r={4.5} fill={Ramp.secondary[900]} />
      {line('M111 178v8', Ramp.secondary[900], 3.5)}
    </G>
  ),
  bell: (
    <G transform="translate(0 10)">
      <Path d="M91 188c8-6 6-14 8-22 2-9 7-13 12-13s10 4 12 13c2 8 0 16 8 22z" fill={Ramp.secondary[300]} />
      <Circle cx={111} cy={152} r={4} fill={Ramp.secondary[600]} />
      <Path d="M104 192a7 6 0 0 0 14 0z" fill={Ramp.secondary[600]} />
      {line('M78 160c-3 5-4 10-3 16M144 160c3 5 4 10 3 16', Ramp.primary[300], 2.6)}
    </G>
  ),
  book: (
    <>
      <Rect x={84} y={164} width={54} height={34} rx={6} fill="#FFFCF5" stroke={Ramp.primary[700]} strokeWidth={3} />
      {line('M111 167v28', Ramp.primary[700], 2.4)}
      {line('M91 175h13M91 183h13M118 175h12', Ramp.primary[200], 2.6)}
    </>
  ),
  pencil: (
    <G transform="rotate(38 138 172)">
      <Rect x={134} y={150} width={8} height={30} rx={3} fill={Ramp.secondary[400]} />
      <Path d="M134 180h8l-4 9z" fill={INK} />
    </G>
  ),
};
