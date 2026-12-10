import { Figtree_400Regular, Figtree_600SemiBold } from '@expo-google-fonts/figtree';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { Palette } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { configureNotifications } from '@/services/reminderService';

SplashScreen.preventAutoHideAsync();
void configureNotifications();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    // Body text
    Figtree_400Regular,
    Figtree_600SemiBold,
    // Headings
    QanelasSoft_SemiBold: require('@/assets/fonts/QanelasSoft-SemiBold.otf'),
    QanelasSoft_Bold: require('@/assets/fonts/QanelasSoft-Bold.otf'),
    QanelasSoft_ExtraBold: require('@/assets/fonts/QanelasSoft-ExtraBold.otf'),
  });

  if (!loaded && !error) return null;

  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Navigator />
    </AuthProvider>
  );
}

/**
 * Chooses what the user can reach. A new phone sees only the introduction until it is finished.
 * Without a session only the login and register screens exist;
 * with a session (or as a guest) only the app screens exist. Expo Router redirects by itself
 * when the answer changes, for example right after logging in or out.
 */
function Navigator() {
  const { status, onboarded } = useAuth();
  const ready = status !== 'loading';
  const signedOut = status === 'signedOut';

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Palette.background },
      }}>
      {/* The redirectTo values send people to the login. Without them the router picks the allowed route
          with the shortest name, which is "lupa". */}
      <Stack.Protected guard={!onboarded} redirectTo={signedOut ? '/masuk' : undefined}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={onboarded && !signedOut} redirectTo={onboarded ? '/masuk' : undefined}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="checkin" />
        <Stack.Screen name="checkin/[id]" />
        <Stack.Screen name="checkin/[id]/edit" />
        <Stack.Screen name="checkin/[id]/hapus" />
        <Stack.Screen name="coping/[id]" />
        <Stack.Screen name="coping/cerita" />
        <Stack.Screen name="who5" />
        <Stack.Screen name="who5/isi" />
        <Stack.Screen name="who5/hasil" />
        <Stack.Screen name="jurnal" />
        <Stack.Screen name="jurnal/[id]" />
        <Stack.Screen name="pengingat" />
        <Stack.Screen name="pengingat/waktu" />
        <Stack.Screen name="privasi" />
        <Stack.Screen name="privasi/bagikan" />
        <Stack.Screen name="privasi/hapus" />
        <Stack.Screen name="privasi/terhapus" />
        <Stack.Screen name="krisis" />
        <Stack.Screen name="wawasan" />
        <Stack.Screen name="tidur" />
        <Stack.Screen name="obat" />
        <Stack.Screen name="kota" />
        <Stack.Screen name="tema" />
        <Stack.Screen name="sandi" />
      </Stack.Protected>
      <Stack.Protected guard={onboarded && signedOut}>
        <Stack.Screen name="masuk" />
        <Stack.Screen name="daftar" />
        <Stack.Screen name="lupa" />
      </Stack.Protected>
    </Stack>
  );
}
