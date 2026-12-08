import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/ui/Card';
import { Tones, Type, type Tone } from '@/constants/theme';

type Props = {
  title: string;
  body: string;
  /** Soft fill that says what kind of card this is. */
  tone?: Tone;
  /** A fill that does not come from a tone, such as the colour of a mood. */
  fill?: string;
  actionLabel?: string;
  onAction?: () => void;
  /**
   * Makes the whole card tappable. A tappable card is lifted and shows an arrow;
   * a card that only informs stays flat.
   */
  onPress?: () => void;
  /** Cuts the body after this many lines (used for note previews). */
  bodyLines?: number;
  /** A picture at the right, such as a mood cloud or the mascot. */
  art?: ReactNode;
};

export function InfoCard({
  title,
  body,
  tone = 'blueSoft',
  fill,
  actionLabel,
  onAction,
  onPress,
  bodyLines,
  art,
}: Props) {
  // "white" keeps the card's own surface: solid when pressable, see-through when not.
  const background = fill ?? (tone === 'white' ? undefined : Tones[tone]);
  return (
    <Card fill={background} onPress={onPress} style={styles.card}>
      <View style={styles.row}>
        <View style={styles.text}>
          <Text style={Type.subheading}>{title}</Text>
          <Text numberOfLines={bodyLines} style={Type.body}>
            {body}
          </Text>
        </View>
        {art}
        {onPress && !actionLabel ? <Icon name="arrow-right" size={20} /> : null}
      </View>
      {actionLabel ? <Button variant="secondary" label={actionLabel} onPress={onAction ?? onPress} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, gap: 4 },
});
