import * as SecureStore from 'expo-secure-store';

import type { AuthUser } from './api';

const TOKEN = 'teduh.token';
const USER = 'teduh.user';
const GUEST = 'teduh.guest';
const ONBOARDED = 'teduh.onboarded';

export type StoredAuth = {
  token: string | null;
  user: AuthUser | null;
  guest: boolean;
  /** The introduction was finished on this phone. */
  onboarded: boolean;
};

/** The login token and profile live in the device's secure storage, never in the database. */
export async function loadAuth(): Promise<StoredAuth> {
  try {
    const [token, userJson, guest, onboarded] = await Promise.all([
      SecureStore.getItemAsync(TOKEN),
      SecureStore.getItemAsync(USER),
      SecureStore.getItemAsync(GUEST),
      SecureStore.getItemAsync(ONBOARDED),
    ]);
    return {
      token,
      user: userJson ? (JSON.parse(userJson) as AuthUser) : null,
      guest: guest === '1',
      onboarded: onboarded === '1',
    };
  } catch (error) {
    console.warn('Gagal membaca sesi login', error);
    return { token: null, user: null, guest: false, onboarded: false };
  }
}

export async function saveOnboarded(): Promise<void> {
  try {
    await SecureStore.setItemAsync(ONBOARDED, '1');
  } catch (error) {
    // Not worth blocking anyone: at worst the introduction shows once more.
    console.warn('Gagal menyimpan status perkenalan', error);
  }
}

export async function saveSession(token: string, user: AuthUser): Promise<void> {
  await SecureStore.setItemAsync(TOKEN, token);
  await SecureStore.setItemAsync(USER, JSON.stringify(user));
  await SecureStore.deleteItemAsync(GUEST);
}

export async function saveUser(user: AuthUser): Promise<void> {
  await SecureStore.setItemAsync(USER, JSON.stringify(user));
}

export async function setGuest(guest: boolean): Promise<void> {
  if (guest) await SecureStore.setItemAsync(GUEST, '1');
  else await SecureStore.deleteItemAsync(GUEST);
}

export async function clearSession(): Promise<void> {
  await Promise.all([SecureStore.deleteItemAsync(TOKEN), SecureStore.deleteItemAsync(USER)]);
}
