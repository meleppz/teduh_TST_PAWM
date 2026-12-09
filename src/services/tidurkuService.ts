import * as SecureStore from 'expo-secure-store';

import { TIDURKU_URL } from '@/config';
import { addDays, localDay } from '@/utils/date';

import { ApiError, NetworkError } from './api';
import { getDatabaseOwner } from './db';
import { partnerRequest } from './partnerRequest';
import { getSetting, setSetting } from './settingsService';
import { toNights, type Night } from './sleepInsight';

/**
 * The optional link to TidurKu, the sleep tracker of another group (nomtan). The user signs in to
 * their own TidurKu account and the phone reads their own sleep sessions. Nothing goes through the
 * Teduh server, and nothing of Teduh's is sent to TidurKu.
 *
 * Only the login token is kept (in secure storage), never the password. The token is short-lived,
 * so the last sleep data stays on the phone and is shown until the user signs in again.
 */

/** How far back sleep is compared with mood. */
export const SLEEP_DAYS = 60;
const CACHE_KEY = 'tidurku.cache';

type Link = { token: string; email: string; expiresAt: number };
type Cache = { email: string; fetchedAt: string; nights: Night[] };

export type SleepState =
  | { status: 'unlinked' }
  | {
      status: 'linked';
      email: string;
      /** Null until sleep data was fetched at least once. */
      data: { fetchedAt: string; nights: Night[] } | null;
      /** expired: sign in again. offline: TidurKu did not answer. failed: it answered with an error. */
      problem: 'expired' | 'offline' | 'failed' | null;
    };

/** One link per Teduh account (and one for guest mode), like the rest of the data. */
const storeKey = (owner: string | null) => `teduh.tidurku.${(owner ?? 'guest').replace(/[^a-zA-Z0-9_-]/g, '_')}`;

async function readLink(): Promise<Link | null> {
  const raw = await SecureStore.getItemAsync(storeKey(getDatabaseOwner()));
  return raw ? (JSON.parse(raw) as Link) : null;
}

const saveLink = (link: Link) => SecureStore.setItemAsync(storeKey(getDatabaseOwner()), JSON.stringify(link));

const request = <T,>(path: string, options?: { token?: string; body?: unknown }) =>
  partnerRequest<T>('TidurKu', TIDURKU_URL + path, options);

/** Signs in to TidurKu. The password is only sent to TidurKu and is not kept. */
export async function linkTidurku(email: string, password: string, now: Date = new Date()): Promise<void> {
  const address = email.trim().toLowerCase();
  const result = await request<{ accessToken: string; expiresIn: number }>('/auth/login', {
    body: { email: address, password },
  });
  await saveLink({ token: result.accessToken, email: address, expiresAt: now.getTime() + result.expiresIn * 1000 });
}

/** Forgets the link and the sleep data kept on this phone. */
export async function unlinkTidurku(): Promise<void> {
  await SecureStore.deleteItemAsync(storeKey(getDatabaseOwner()));
  await setSetting(CACHE_KEY, null);
}

/** For a Teduh account that is being deleted: its database goes away, this removes the token. */
export const forgetTidurkuToken = (owner: string) => SecureStore.deleteItemAsync(storeKey(owner));

/** The email of the linked account and whether its login still works, without any network call. */
export async function getTidurkuLink(now: Date = new Date()): Promise<{ email: string; expired: boolean } | null> {
  const link = await readLink();
  return link ? { email: link.email, expired: now.getTime() >= link.expiresAt } : null;
}

/** Fetches fresh sleep data when it can, and otherwise returns what was fetched before. */
export async function loadSleep(now: Date = new Date()): Promise<SleepState> {
  const link = await readLink();
  if (!link) return { status: 'unlinked' };

  const cache = await getSetting<Cache | null>(CACHE_KEY, null);
  // Data of another TidurKu account is never shown.
  const data = cache && cache.email === link.email ? { fetchedAt: cache.fetchedAt, nights: cache.nights } : null;
  const linked = { status: 'linked', email: link.email, data } as const;

  if (now.getTime() >= link.expiresAt) return { ...linked, problem: 'expired' };

  try {
    const from = localDay(addDays(now, -SLEEP_DAYS));
    const result = await request<{ items: { endAt: string; durationMinutes: number }[] }>(
      `/sleep-sessions?from=${from}&limit=100`,
      { token: link.token },
    );
    const fresh = { fetchedAt: now.toISOString(), nights: toNights(result.items) };
    await setSetting<Cache>(CACHE_KEY, { email: link.email, ...fresh });
    return { ...linked, data: fresh, problem: null };
  } catch (error) {
    if (error instanceof NetworkError) return { ...linked, problem: 'offline' };
    if (error instanceof ApiError && error.status === 401) {
      await saveLink({ ...link, expiresAt: 0 });
      return { ...linked, problem: 'expired' };
    }
    console.warn('Gagal mengambil data tidur', error);
    return { ...linked, problem: 'failed' };
  }
}
