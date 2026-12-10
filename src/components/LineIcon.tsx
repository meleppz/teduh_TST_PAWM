import Svg, { Path } from 'react-native-svg';

import { Palette } from '@/constants/theme';

/** A few line icons that need to take any colour, in the same rounded style as the Figma set. */
const PATHS = {
  plus: 'M12 5v14M5 12h14',
  cloudRain: 'M7 15a4 4 0 0 1-.500-7.970A5.500 5.500 0 0 1 17 8.500a3.300 3.300 0 0 1 .500 6.500M8 18l-1 3M12.500 18l-1 3M17 18l-1 3',
  book: 'M5 19V6a3 3 0 0 1 3-3h11v14H8a3 3 0 0 0-3 3 1 1 0 0 0 1 1h13',
  wallet: 'M17 8V5H6a2 2 0 0 0 0 4h14v11H6a2 2 0 0 1-2-2V7M16 14.500h.01',
  moon: 'M19 14.5A8 8 0 0 1 9.5 5a8 8 0 1 0 9.5 9.5Z',
  wind: 'M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h6',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.5 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.300-1 .900-1 1.700M12 17h.01',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.500V12l3 2',
  chevron: 'M9.5 6l6 6-6 6',
  eye: 'M2.5 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  pen: 'M4 20l1-4L16 5a2.100 2.100 0 0 1 3 3L8 19l-4 1ZM14 7l3 3',
  leaf: 'M5 19c0-9 5-14 15-14 0 10-5 15-12 14M5 19c2-5 5-8 9-10',
  flag: 'M6 21V4M6 5h11l-2.500 4L17 13H6',
  heart: 'M12 20S4 15.500 4 9.500a4.300 4.300 0 0 1 8-2.200 4.300 4.300 0 0 1 8 2.200C20 15.500 12 20 12 20Z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16 16l4.500 4.500',
  chat: 'M20.500 11.500a8.500 7.500 0 0 1-12.300 6.700L4 19.500l1.300-3.700A7.500 7.500 0 0 1 3.500 11.500a8.500 7.500 0 0 1 17 0ZM8.500 11.500h.01M12 11.500h.01M15.500 11.500h.01',
  drop: 'M12 3.500s6.500 6.700 6.500 11a6.500 6.500 0 0 1-13 0c0-4.300 6.500-11 6.500-11Z',
};

export type LineIconName = keyof typeof PATHS;

type Props = {
  name: LineIconName;
  size?: number;
  color?: string;
  width?: number;
};

export function LineIcon({ name, size = 22, color = Palette.text, width = 1.9 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d={PATHS[name]}
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
