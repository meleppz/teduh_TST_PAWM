import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import { Card } from '@/components/ui/Card';
import { Hero, layout, Notice } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Palette, Tones, Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { describeError, type FieldErrors } from '@/services/api';
import {
  PASSWORD_RULES,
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
    mascot: 'wave' as const,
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
    <Screen sky="morning">
      <KeyboardAvoidingView style={layout.flex} behavior="padding">
        <ScrollView contentContainerStyle={[layout.content, styles.content]} keyboardShouldPersistTaps="handled">
          <Hero big={mode === 'login'} title={copy.title} subtitle={copy.subtitle} mascot={submitting ? 'wait' : copy.mascot} width={128} />

          {formError ? <Notice message={formError} /> : null}

          <Card fill={Palette.surface} style={styles.form}>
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
              // Registration points out a wrong format as soon as the field is left.
              onBlur={() => {
                if (mode === 'register' && email) {
                  setFields((current) => ({ ...current, email: validateEmail(email) ?? undefined }));
                }
              }}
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
              password
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              textContentType={mode === 'login' ? 'password' : 'newPassword'}
              returnKeyType="done"
              onSubmitEditing={submit}
            />

            {mode === 'register' ? (
              <PasswordChecklist password={password} />
            ) : (
              <Pressable accessibilityRole="link" onPress={() => router.push('/lupa')} hitSlop={8} style={styles.forgot}>
                <Text style={styles.link}>Lupa kata sandi?</Text>
              </Pressable>
            )}

            <Text style={Type.caption}>
              {mode === 'register' ? 'Setelah daftar' : 'Setelah masuk'}, check-in, hasil WHO-5, dan
              riwayat coping otomatis dicadangkan ke server Teduh, termasuk yang kamu catat tanpa akun.
              Jurnal tidak pernah dikirim. Cadangan bisa dimatikan di Profil.
            </Text>

            <Button label={submitting ? 'Memproses…' : copy.action} onPress={submit} disabled={submitting} />
          </Card>

          <View style={styles.switchRow}>
            <Text style={Type.body}>{copy.switchText}</Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => router.replace(copy.switchTo)}
              hitSlop={8}>
              <Text style={styles.link}>{copy.switchAction}</Text>
            </Pressable>
          </View>

          <Card fill={Tones.blue} style={styles.guest}>
            <Text style={Type.bodyBold}>Belum mau bikin akun?</Text>
            <Text style={Type.body}>
              Kamu tetap bisa memakai Teduh. Datamu tersimpan di ponsel ini, dan kamu bisa masuk kapan saja.
            </Text>
            <Button variant="outline" label="Lanjut tanpa akun" onPress={continueAsGuest} />
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

/** The password rules, each ticked as soon as the typed password meets it. */
function PasswordChecklist({ password }: { password: string }) {
  return (
    <View style={styles.rules}>
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password);
        return (
          <Text
            key={rule.label}
            accessibilityLabel={`${rule.label}: ${met ? 'sudah' : 'belum'}`}
            style={met ? styles.ruleMet : Type.caption}>
            {`${met ? '✓' : '○'}  ${rule.label}`}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: 20 },
  form: { padding: 18, gap: 14 },
  // Pulled toward the password field it belongs to.
  rules: { marginTop: -8, gap: 2 },
  ruleMet: { ...Type.captionBold, color: Palette.primary },
  switchRow: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  link: { ...Type.bodyBold, color: Palette.primary },
  forgot: { alignSelf: 'flex-end', marginTop: -4 },
  guest: { gap: 8, padding: 18 },
});
