import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Mascot } from '@/components/Mascot';
import { TextField } from '@/components/TextField';
import { Palette, Radius, Tones, Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { describeError, type FieldErrors } from '@/services/api';
import {
  validateDisplayName,
  validateEmail,
  validateLoginPassword,
  validateNewPassword,
} from '@/utils/validators';

type Props = { mode: 'login' | 'register' };

const COPY = {
  login: {
    title: 'Halo lagi.',
    subtitle: 'Masuk ke akun Teduh-mu.',
    action: 'Masuk',
    switchText: 'Belum punya akun?',
    switchAction: 'Daftar',
    switchTo: '/daftar' as const,
    mascot: 'shining' as const,
  },
  register: {
    title: 'Yuk, kenalan dulu.',
    subtitle: 'Buat akun Teduh. Cukup email dan kata sandi.',
    action: 'Daftar',
    switchText: 'Sudah punya akun?',
    switchAction: 'Masuk',
    switchTo: '/masuk' as const,
    mascot: 'hug' as const,
  },
};

/** Login and registration share one form: the same fields, checks and error handling. */
export function AuthForm({ mode }: Props) {
  const { signIn, register, continueAsGuest } = useAuth();
  const copy = COPY[mode];

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fields, setFields] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clear = (key: keyof FieldErrors) => {
    setFields((current) => ({ ...current, [key]: undefined }));
    setFormError(null);
  };

  const submit = async () => {
    if (submitting) return;

    // Check on the phone first, so mistakes are caught without waiting for the server.
    const found: FieldErrors = {
      email: validateEmail(email) ?? undefined,
      password:
        (mode === 'register' ? validateNewPassword(password) : validateLoginPassword(password)) ?? undefined,
      displayName: mode === 'register' ? (validateDisplayName(displayName) ?? undefined) : undefined,
    };
    if (found.email || found.password || found.displayName) {
      setFields(found);
      setFormError(null);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      if (mode === 'login') await signIn(email, password);
      else await register(email, password, displayName);
      // The route guard moves to the main screens by itself once the session starts.
    } catch (error) {
      const described = describeError(error);
      setFields(described.fields);
      setFormError(described.message);
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text accessibilityRole="header" style={Type.display}>
                {copy.title}
              </Text>
              <Text style={Type.bodyLg}>{copy.subtitle}</Text>
            </View>
            <Mascot name={copy.mascot} width={96} />
          </View>

          {formError ? (
            <View accessibilityLiveRegion="polite" style={styles.banner}>
              <Text style={styles.bannerText}>{formError}</Text>
            </View>
          ) : null}

          {mode === 'register' ? (
            <TextField
              label="Nama panggilan (opsional)"
              value={displayName}
              onChangeText={(text) => {
                setDisplayName(text);
                clear('displayName');
              }}
              error={fields.displayName}
              placeholder="Nara"
              autoCapitalize="words"
              autoComplete="given-name"
              textContentType="givenName"
              returnKeyType="next"
            />
          ) : null}

          <TextField
            label="Email"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              clear('email');
            }}
            error={fields.email}
            placeholder="nama@email.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
          />

          <TextField
            label="Kata sandi"
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              clear('password');
            }}
            error={fields.password}
            hint={mode === 'register' ? 'Minimal 8 karakter.' : undefined}
            password
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            textContentType={mode === 'login' ? 'password' : 'newPassword'}
            returnKeyType="done"
            onSubmitEditing={submit}
          />

          <Button label={submitting ? 'Memproses…' : copy.action} onPress={submit} disabled={submitting} />

          <View style={styles.switchRow}>
            <Text style={Type.body}>{copy.switchText}</Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => router.replace(copy.switchTo)}
              hitSlop={8}>
              <Text style={styles.link}>{copy.switchAction}</Text>
            </Pressable>
          </View>

          <View style={styles.guest}>
            <Text style={Type.bodyBold}>Belum mau bikin akun?</Text>
            <Text style={Type.body}>
              Kamu tetap bisa memakai Teduh. Datamu tersimpan di ponsel ini, dan kamu bisa masuk kapan saja.
            </Text>
            <Button variant="outline" label="Lanjut tanpa akun" onPress={continueAsGuest} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Palette.background },
  flex: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 24, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerText: { flex: 1, gap: 4 },
  banner: {
    padding: 14,
    borderRadius: Radius.md,
    backgroundColor: '#FFF5F5', // Danger/50
    borderWidth: 1.5,
    borderColor: Palette.danger,
  },
  bannerText: { ...Type.bodyBold, color: Palette.error },
  switchRow: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  link: { ...Type.bodyBold, color: Palette.primary },
  guest: {
    gap: 8,
    padding: 18,
    borderRadius: Radius.lg,
    backgroundColor: Tones.blue,
  },
});
