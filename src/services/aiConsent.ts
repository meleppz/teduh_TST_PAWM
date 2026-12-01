import { getSetting, setSetting } from './settingsService';

/**
 * Remembers, per account on this phone, that the user agreed to the AI notice and said they
 * are 18 or older. "Hapus semua data" clears it together with the other settings.
 */
const key = (userId: string) => `ai.consent.${userId}`;

export async function hasAiConsent(userId: string): Promise<boolean> {
  const saved = await getSetting<{ adult?: boolean } | null>(key(userId), null);
  return saved?.adult === true;
}

export async function saveAiConsent(userId: string, now: Date = new Date()): Promise<void> {
  await setSetting(key(userId), { adult: true, agreedAt: now.toISOString() });
}
