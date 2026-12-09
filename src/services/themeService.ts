import { reloadAppAsync } from 'expo';
import * as SecureStore from 'expo-secure-store';

import { THEME_KEY, themeName, type ThemeName } from '@/constants/theme';

/**
 * Switches the colour theme. Every screen reads its colours when the app starts, so the choice is
 * saved and the app reloads itself (the same JavaScript, nothing is downloaded or lost: accounts
 * and data stay as they were).
 */
export async function chooseTheme(name: ThemeName): Promise<void> {
  if (name === themeName) return;
  SecureStore.setItem(THEME_KEY, name);
  await reloadAppAsync('Ganti tema warna');
}
