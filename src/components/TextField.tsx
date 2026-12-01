import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { Palette, Radius, Ramp, Type } from '@/constants/theme';

type Props = Omit<TextInputProps, 'style' | 'secureTextEntry'> & {
  label: string;
  /** Message under the field when its value is not acceptable. */
  error?: string;
  /** Helper text shown while there is no error. */
  hint?: string;
  /** Password field with a show/hide button. */
  password?: boolean;
};

/** Labelled text field with focus, error and (optional) show-password states. */
export function TextField({ label, error, hint, password, onFocus, onBlur, ...input }: Props) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);

  return (
    <View style={styles.wrapper}>
      <Text style={Type.bodyBold}>{label}</Text>
      <View
        style={[
          styles.box,
          input.multiline && styles.boxMultiline,
          focused && styles.boxFocused,
          !!error && styles.boxError,
        ]}>
        <TextInput
          {...input}
          accessibilityLabel={label}
          secureTextEntry={password && hidden}
          placeholderTextColor={`${Palette.text}80`}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          textAlignVertical={input.multiline ? 'top' : undefined}
          style={[styles.input, Type.bodyLg, { lineHeight: undefined }, input.multiline && styles.inputMultiline]}
        />
        {password ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Tampilkan kata sandi' : 'Sembunyikan kata sandi'}
            onPress={() => setHidden((value) => !value)}
            hitSlop={8}>
            <Text style={styles.toggle}>{hidden ? 'Lihat' : 'Sembunyikan'}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={Type.caption}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { alignSelf: 'stretch', gap: 6 },
  box: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: Ramp.neutral[400],
    borderRadius: Radius.md,
    backgroundColor: Palette.surface,
  },
  boxFocused: { borderColor: Palette.primary, borderWidth: 2 },
  boxError: { borderColor: Palette.danger, borderWidth: 2 },
  boxMultiline: { height: undefined, minHeight: 140, alignItems: 'flex-start', paddingVertical: 12 },
  input: { flex: 1, padding: 0 },
  inputMultiline: { minHeight: 112 },
  toggle: { ...Type.bodyBold, color: Palette.primary },
  error: { ...Type.body, color: Palette.error },
});
