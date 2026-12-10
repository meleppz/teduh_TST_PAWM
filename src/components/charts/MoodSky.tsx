import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { MoodCloud } from '@/components/MoodCloud';
import { Radius, Ramp, Type } from '@/constants/theme';
import { MOODS } from '@/data/labels';
import { addDays, formatShortDate, localDay } from '@/utils/date';
import { fillDay, openCheckInOfDay } from '@/utils/openDay';

const SHORT_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONDAY_FIRST = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const moodName = (average: number) => MOODS[Math.round(average) - 1]?.label ?? '';

type Props = {
  now: Date;
  /** Average mood per local day. */
  averages: Record<string, number>;
  /** Days that can still be filled in. */
  fillable: Set<string>;
};

const PLOT_HEIGHT = 196;
const CLOUD = 38;
/** Height of a cloud's centre: the lighter the day, the higher it floats. */
const yOf = (mood: number) => 20 + (5 - mood) * 34;

/** The last seven days as clouds in a sky. */
export function WeekSky({ now, averages, fillable }: Props) {
  const [width, setWidth] = useState(320);
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const column = width / 7;

  const days = Array.from({ length: 7 }, (_, i) => addDays(now, i - 6)).map((date, index) => ({
    date,
    day: localDay(date),
    x: column * index + column / 2,
    average: averages[localDay(date)],
  }));

  // A smooth dotted line through the days that have a check-in.
  const points = days.filter((d) => d.average !== undefined).map((d) => ({ x: d.x, y: yOf(d.average) }));
  const path = points
    .map((point, i) => {
      if (i === 0) return `M${point.x} ${point.y}`;
      const last = points[i - 1];
      const middle = (last.x + point.x) / 2;
      return `C${middle} ${last.y} ${middle} ${point.y} ${point.x} ${point.y}`;
    })
    .join(' ');

  return (
    <View onLayout={onLayout} style={styles.plot}>
      <Svg width={width} height={PLOT_HEIGHT} style={StyleSheet.absoluteFill}>
        {points.length > 1 ? (
          <Path
            d={path}
            fill="none"
            stroke={Ramp.primary[300]}
            strokeWidth={3}
            strokeDasharray="1 8"
            strokeLinecap="round"
          />
        ) : null}
      </Svg>

      {days.map(({ date, day, x, average }) => {
        const today = day === localDay(now);
        const canFill = average === undefined && fillable.has(day);
        const top = average === undefined ? yOf(1) : yOf(average);
        return (
          <View key={day} style={styles.column}>
            <Pressable
              disabled={average === undefined && !canFill}
              accessibilityRole="button"
              accessibilityLabel={`${formatShortDate(date)}, ${
                average === undefined ? (canFill ? 'isi check-in' : 'kosong') : moodName(average)
              }`}
              onPress={() => (average === undefined ? fillDay(day) : void openCheckInOfDay(day))}
              style={[styles.hit, { left: x - column / 2, width: column, top: top - 24 }]}>
              <MoodCloud mood={average} width={Math.min(CLOUD, column)} fillable={canFill} />
            </Pressable>
            <Text style={[today ? styles.dayToday : styles.day, { left: x - column / 2, width: column }]}>
              {SHORT_DAYS[date.getDay()]}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** The current month as a calendar of clouds, reaching back far enough to fill in missed days. */
export function MonthSky({ now, averages, fillable }: Props) {
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const length = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  // The oldest day that can still be filled in may belong to the previous month.
  const oldest = [...fillable].sort()[0];
  const before: Date[] = [];
  for (let date = addDays(first, -1); oldest && localDay(date) >= oldest; date = addDays(date, -1)) {
    before.unshift(date);
  }
  // Weeks start on Monday.
  const blanks = ((before[0] ?? first).getDay() + 6) % 7;
  const cells = [
    ...Array.from({ length: blanks }, () => null),
    ...before,
    ...Array.from({ length }, (_, i) => new Date(now.getFullYear(), now.getMonth(), i + 1)),
  ];

  return (
    <View style={styles.calendar}>
      {MONDAY_FIRST.map((label) => (
        <Text key={label} style={styles.weekday}>
          {label}
        </Text>
      ))}
      {cells.map((date, index) => {
        if (!date) return <View key={`blank-${index}`} style={styles.cell} />;
        const day = localDay(date);
        const average = averages[day];
        const canFill = average === undefined && fillable.has(day);
        const today = day === localDay(now);
        return (
          <Pressable
            key={day}
            disabled={average === undefined && !canFill}
            accessibilityRole="button"
            accessibilityLabel={`${formatShortDate(date)}, ${
              average === undefined ? (canFill ? 'isi check-in' : 'kosong') : moodName(average)
            }`}
            onPress={() => (average === undefined ? fillDay(day) : void openCheckInOfDay(day))}
            style={[styles.cell, today && styles.cellToday]}>
            <View style={styles.cellCloud}>
              {average !== undefined || canFill ? <MoodCloud mood={average} width={30} fillable={canFill} /> : null}
            </View>
            <Text style={today ? Type.captionBold : Type.caption}>{date.getDate()}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  plot: { alignSelf: 'stretch', height: PLOT_HEIGHT + 22 },
  column: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, pointerEvents: 'box-none' },
  hit: { position: 'absolute', height: 48, alignItems: 'center', justifyContent: 'center' },
  day: { ...Type.caption, position: 'absolute', bottom: 0, textAlign: 'center' },
  dayToday: { ...Type.captionBold, position: 'absolute', bottom: 0, textAlign: 'center' },
  calendar: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'stretch' },
  weekday: { ...Type.captionBold, width: `${100 / 7}%`, textAlign: 'center', paddingBottom: 6 },
  cell: { width: `${100 / 7}%`, minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.sm },
  cellToday: { backgroundColor: Ramp.primary[100] },
  cellCloud: { height: 26, justifyContent: 'center' },
});
