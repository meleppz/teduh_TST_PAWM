import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Mascot, type MascotName } from '@/components/Mascot';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { Palette, Type } from '@/constants/theme';

/** A centred question before something that cannot be undone. The text and buttons are the children. */
export function ConfirmScreen({
  mascot,
  title,
  children,
}: {
  mascot: MascotName;
  title: string;
  children: ReactNode;
}) {
  return (
    <Screen sky="rain">
      <ScrollView contentContainerStyle={styles.content}>
        <Card fill={Palette.surface} style={styles.card}>
          <Mascot name={mascot} width={140} style={styles.mascot} />
          <Text accessibilityRole="header" style={[Type.title, styles.title]}>
            {title}
          </Text>
          {children}
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: { padding: 22, gap: 14 },
  mascot: { alignSelf: 'center' },
  title: { textAlign: 'center' },
});
