import * as SecureStore from 'expo-secure-store';

import { HEALTHIFY_URL } from '@/config';

import { ApiError, NetworkError } from './api';
import { getDatabaseOwner } from './db';
import { isViaTeduhOn, loginViaTeduh, turnOffViaTeduh, type ViaTeduh } from './federationService';
import { partnerRequest } from './partnerRequest';
import type { MedicineCategory } from './medicineNotes';
import { getSetting, setSetting } from './settingsService';

/**
 * The optional link to Healthify, the medicine cabinet of another group. The user signs in to their
 * own Healthify account and the phone reads their own list of medicines. Teduh only reads: it never
 * changes anything there, nothing goes through the Teduh server, and nothing of Teduh's is sent.
 *
 * Only the login token is kept (in secure storage), never the password. The token lasts a day, so
 * the last list stays on the phone and is shown until the user signs in again.
 */

/** Healthify's login answer has no expiry; their tokens last 24 hours. */
const TOKEN_MS = 24 * 60 * 60 * 1000;
const CACHE_KEY = 'healthify.cache';

export type Medicine = {
  id: number;
  name: string;
  unit: string | null;
  dosePerIntake: number;
  intakesPerDay: number;
  stock: number;
  /** Healthify's estimate of how long the stock lasts, or null when it has none. */
  daysLeft: number | null;
  /** From Healthify's catalogue. Null when it did not say (an older Healthify, or an old saved list). */
  category: MedicineCategory | null;
  /** Healthify's words: kantuk, susah_tidur, pola_tidur, mood. */
  effects: string[];
  /** Common effects from the label of the medicine. Not advice. */
  sideEffects: string[];
};

type MedicineResponse = {
  id: number;
  name: string;
  unit?: string | null;
  dose_per_intake: number;
  intakes_per_day: number;
  stock_units: number;
  days_left: number | null;
  category?: string | null;
  effects?: unknown;
  side_effects?: unknown;
};

type Link = { token: string; email: string; expiresAt: number };
type Cache = { email: string; fetchedAt: string; medicines: Medicine[] };

export type MedicineState =
  | { status: 'unlinked' }
  | {
      status: 'linked';
      email: string;
      /** Null until the list was fetched at least once. */
      data: { fetchedAt: string; medicines: Medicine[] } | null;
      /** expired: sign in again. offline: Healthify did not answer. failed: it answered with an error. */
      problem: 'expired' | 'offline' | 'failed' | null;
    };

/** One link per Teduh account (and one for guest mode), like the rest of the data. */
const storeKey = (owner: string | null) =>
  `teduh.healthify.${(owner ?? 'guest').replace(/[^a-zA-Z0-9_-]/g, '_')}`;

async function readLink(): Promise<Link | null> {
  const raw = await SecureStore.getItemAsync(storeKey(getDatabaseOwner()));
  return raw ? (JSON.parse(raw) as Link) : null;
}

const saveLink = (link: Link) => SecureStore.setItemAsync(storeKey(getDatabaseOwner()), JSON.stringify(link));

const request = <T,>(path: string, options?: { token?: string; body?: unknown }) =>
  partnerRequest<T>('Healthify', HEALTHIFY_URL + path, options);

/** Signs in to Healthify. The password is only sent to Healthify and is not kept. */
export async function linkHealthify(email: string, password: string, now: Date = new Date()): Promise<void> {
  const address = email.trim().toLowerCase();
  const result = await request<{ access_token: string }>('/auth/login', { body: { email: address, password } });
  await saveLink({ token: result.access_token, email: address, expiresAt: now.getTime() + TOKEN_MS });
}

/**
 * Logs in with the Teduh account instead of a password (shared account). When the other app already has an
 * account with this email it asks for that account's password once: pass it in `password`.
 */
export async function linkHealthifyViaTeduh(password?: string, now: Date = new Date()): Promise<ViaTeduh> {
  const result = await loginViaTeduh('healthify', password, now);
  if (result.status === 'ok') await saveLink(result.link);
  return result;
}

/** Forgets the link and the medicine list kept on this phone. */
export async function unlinkHealthify(): Promise<void> {
  // Otherwise the automatic login would simply link it again at the next visit.
  await turnOffViaTeduh('healthify');
  await SecureStore.deleteItemAsync(storeKey(getDatabaseOwner()));
  await setSetting(CACHE_KEY, null);
}

/** For a Teduh account that is being deleted: its database goes away, this removes the token. */
export const forgetHealthifyToken = (owner: string) => SecureStore.deleteItemAsync(storeKey(owner));

/** Only text goes through: a reply of another shape is treated as "nothing listed". */
const texts = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

const toMedicine = (item: MedicineResponse): Medicine => ({
  id: item.id,
  name: item.name,
  unit: item.unit ?? null,
  dosePerIntake: item.dose_per_intake,
  intakesPerDay: item.intakes_per_day,
  stock: item.stock_units,
  daysLeft: item.days_left,
  category: item.category === 'fisik' || item.category === 'mental' ? item.category : null,
  effects: texts(item.effects),
  sideEffects: texts(item.side_effects),
});

/** A list saved before these fields existed has no category or effects: that reads as "none". */
const fromCache = (medicine: Medicine): Medicine => ({
  ...medicine,
  category: medicine.category ?? null,
  effects: medicine.effects ?? [],
  sideEffects: medicine.sideEffects ?? [],
});

/** Fetches a fresh medicine list when it can, and otherwise returns what was fetched before. */
export async function loadMedicines(now: Date = new Date()): Promise<MedicineState> {
  let link = await readLink();
  // No login yet, or it ran out: when the user turned it on, the Teduh account logs in by itself.
  if ((!link || now.getTime() >= link.expiresAt) && (await isViaTeduhOn('healthify'))) {
    const via = await linkHealthifyViaTeduh(undefined, now);
    if (via.status === 'ok') link = via.link;
  }
  if (!link) return { status: 'unlinked' };

  const cache = await getSetting<Cache | null>(CACHE_KEY, null);
  // The list of another Healthify account is never shown.
  const data =
    cache && cache.email === link.email
      ? { fetchedAt: cache.fetchedAt, medicines: cache.medicines.map(fromCache) }
      : null;
  const linked = { status: 'linked', email: link.email, data } as const;

  if (now.getTime() >= link.expiresAt) return { ...linked, problem: 'expired' };

  try {
    const items = await request<MedicineResponse[]>('/medicines', { token: link.token });
    const fresh = { fetchedAt: now.toISOString(), medicines: items.map(toMedicine) };
    await setSetting<Cache>(CACHE_KEY, { email: link.email, ...fresh });
    return { ...linked, data: fresh, problem: null };
  } catch (error) {
    if (error instanceof NetworkError) return { ...linked, problem: 'offline' };
    if (error instanceof ApiError && error.status === 401) {
      await saveLink({ ...link, expiresAt: 0 });
      return { ...linked, problem: 'expired' };
    }
    console.warn('Gagal mengambil daftar obat', error);
    return { ...linked, problem: 'failed' };
  }
}
