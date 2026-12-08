import { StyleSheet, Text } from 'react-native';

import { FontFamily, Type } from '@/constants/theme';

/** "6j 40m" with big digits and small units. */
export function SleepDuration({ minutes }: { minutes: number }) {
  const total = Math.round(minutes);
  return (
    <Text style={Type.stat} accessibilityLabel={`${Math.floor(total / 60)} jam ${total % 60} menit`}>
      {Math.floor(total / 60)}
      <Text style={styles.unit}>j </Text>
      {String(total % 60).padStart(2, '0')}
      <Text style={styles.unit}>m</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  unit: { fontFamily: FontFamily.semibold, fontSize: 14 },
});
