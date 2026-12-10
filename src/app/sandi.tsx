import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, Text } from 'react-native';

import { Button } from '@/components/Button';
import { StackHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { Card } from '@/components/ui/Card';
import { layout, Notice } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Palette, Type } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { ApiError, describeError } from '@/services/api';
import { validateLoginPassword, validateNewPassword } from '@/utils/validators';

export default function ChangePasswordScreen() {
  const { changePassword } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [errors, setErrors] = useState<{ current?: string; next?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (submitting) return;
    const found = {
      current: validateLoginPassword(current) ?? undefined,
      next: validateNewPassword(next) ?? undefined,
    };
    setErrors(found);
    setFormError(null);
    if (found.current || found.next) return;

    setSubmitting(true);
    try {
      await changePassword(current, next);
      Alert.alert('Kata sandi diganti', 'Ponsel lain yang memakai akun ini perlu masuk lagi.');
      router.back();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'WRONG_PASSWORD') {
        setErrors({ current: error.message });
      } else if (error instanceof ApiError && error.status === 401) {
        setFormError('Sesi masukmu sudah berakhir. Keluar, lalu masuk lagi.');
      } else {
        setFormError(describeError(error).message);
      }
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <StackHeader title="Ganti kata sandi" />
      <KeyboardAvoidingView style={layout.flex} behavior="padding">
        <ScrollView contentContainerStyle={layout.content} keyboardShouldPersistTaps="handled">
          {formError ? <Notice message={formError} /> : null}
          <Card fill={Palette.surface} style={{ gap: 14 }}>
            <TextField
              label="Kata sandi saat ini"
              value={current}
              onChangeText={setCurrent}
              error={errors.current}
              password
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="current-password"
              textContentType="password"
            />
            <TextField
              label="Kata sandi baru"
              value={next}
              onChangeText={setNext}
              error={errors.next}
              password
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              onSubmitEditing={submit}
            />
            <Text style={Type.caption}>Minimal 8 karakter, ada huruf dan angka.</Text>
          </Card>
          <Button label={submitting ? 'Menyimpan…' : 'Simpan'} onPress={submit} disabled={submitting} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
