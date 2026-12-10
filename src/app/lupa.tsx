import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, Text } from 'react-native';

import { Button } from '@/components/Button';
import { InfoCard } from '@/components/InfoCard';
import { StackHeader } from '@/components/ScreenHeader';
import { TextField } from '@/components/TextField';
import { Card } from '@/components/ui/Card';
import { layout, Notice } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Palette, Type } from '@/constants/theme';
import { describeError } from '@/services/api';
import { api } from '@/services/apiClient';
import { validateEmail } from '@/utils/validators';

/** Asks the server to mail a link for a new password. The new password is typed on that page. */
export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    if (submitting) return;
    const found = validateEmail(email);
    if (found) {
      setError(found);
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await api.forgotPassword(email.trim());
      setSent(true);
    } catch (failure) {
      setFormError(describeError(failure).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen>
      <StackHeader title="Lupa kata sandi" />
      <KeyboardAvoidingView style={layout.flex} behavior="padding">
        <ScrollView contentContainerStyle={layout.content} keyboardShouldPersistTaps="handled">
          {sent ? (
            <>
              <InfoCard
                tone="blueSoft"
                title="Cek emailmu"
                body="Kalau email itu terdaftar, tautan untuk membuat kata sandi baru sudah dikirim. Berlaku 1 jam. Lihat juga folder spam."
              />
              <Button label="Kembali ke masuk" onPress={() => router.back()} />
            </>
          ) : (
            <>
              <Text style={Type.bodyLg}>Tulis email akunmu. Kami kirim tautan untuk membuat kata sandi baru.</Text>
              {formError ? <Notice message={formError} /> : null}
              <Card fill={Palette.surface}>
                <TextField
                  label="Email"
                  value={email}
                  onChangeText={(text) => {
                    setEmail(text);
                    setError(undefined);
                  }}
                  error={error}
                  placeholder="nama@email.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  onSubmitEditing={submit}
                />
              </Card>
              <Button label={submitting ? 'Mengirim…' : 'Kirim tautan'} onPress={submit} disabled={submitting} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
