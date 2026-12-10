import * as Location from 'expo-location';

import { api } from './apiClient';
import type { Forecast } from './api';
import { getSetting, setSetting } from './settingsService';

/**
 * Weather of the coming days. The phone asks the Teduh server, which asks Healthify (another
 * group). The city comes from the phone's location: the nearest one on the list is worked out here,
 * so only its name leaves the phone, never the coordinates.
 */

/** The last city found, used when no position can be read for a moment. */
const CITY_KEY = 'weather.city';
const OFF_KEY = 'weather.off';

/** Same ids and coordinates as the server's list (backend/src/routes/weather.js). */
export const CITIES = [
  { id: 'bandung', name: 'Bandung', lat: -6.91, lon: 107.61 },
  { id: 'jatinangor', name: 'Jatinangor', lat: -6.93, lon: 107.77 },
  { id: 'jakarta', name: 'Jakarta', lat: -6.2, lon: 106.82 },
  { id: 'bogor', name: 'Bogor', lat: -6.6, lon: 106.8 },
  { id: 'depok', name: 'Depok', lat: -6.4, lon: 106.82 },
  { id: 'cirebon', name: 'Cirebon', lat: -6.71, lon: 108.56 },
  { id: 'semarang', name: 'Semarang', lat: -6.97, lon: 110.42 },
  { id: 'yogyakarta', name: 'Yogyakarta', lat: -7.8, lon: 110.36 },
  { id: 'surabaya', name: 'Surabaya', lat: -7.26, lon: 112.75 },
  { id: 'malang', name: 'Malang', lat: -7.98, lon: 112.63 },
  { id: 'denpasar', name: 'Denpasar', lat: -8.65, lon: 115.22 },
  { id: 'medan', name: 'Medan', lat: 3.59, lon: 98.67 },
  { id: 'palembang', name: 'Palembang', lat: -2.99, lon: 104.76 },
  { id: 'balikpapan', name: 'Balikpapan', lat: -1.27, lon: 116.83 },
  { id: 'makassar', name: 'Makassar', lat: -5.15, lon: 119.43 },
];

/** Further than this from every city on the list, there is no data for the area. */
const MAX_DISTANCE_KM = 100;
const POSITION_TIMEOUT_MS = 10_000;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const lat = Math.sin(radians(b.lat - a.lat) / 2);
  const lon = Math.sin(radians(b.lon - a.lon) / 2);
  const h = lat * lat + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * lon * lon;
  return 12742 * Math.asin(Math.sqrt(h));
}

export function nearestCity(position: { lat: number; lon: number }): string | null {
  const [best] = CITIES.map((city) => ({ id: city.id, km: distanceKm(position, city) })).sort((a, b) => a.km - b.km);
  return best.km <= MAX_DISTANCE_KM ? best.id : null;
}

async function readPosition(): Promise<Location.LocationObject | null> {
  const recent = await Location.getLastKnownPositionAsync({ maxAge: 60 * 60_000 });
  if (recent) return recent;
  // A fix indoors can take very long, and the call has no limit of its own.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), POSITION_TIMEOUT_MS);
  });
  try {
    // City precision is enough. No system dialog from here: this runs without a tap.
    const current = Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Low,
      mayShowUserSettingsDialog: false,
    });
    return await Promise.race([current, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export type Place =
  /** No permission yet, or the weather was turned off. */
  | { status: 'off' }
  /** Allowed, but no position can be read and none was read before. */
  | { status: 'unknown' }
  /** Allowed, but too far from every city on the list. */
  | { status: 'outside' }
  | { status: 'city'; city: string };

/** Where the user is, as a city of the list. Never asks for permission. */
export async function locate(): Promise<Place> {
  if (await getSetting<boolean>(OFF_KEY, false)) return { status: 'off' };
  const permission = await Location.getForegroundPermissionsAsync();
  if (!permission.granted) return { status: 'off' };

  const position = await readPosition().catch((error) => {
    console.warn('Lokasi belum terbaca', error);
    return null;
  });
  if (!position) {
    const saved = await getSetting<string | null>(CITY_KEY, null);
    return saved ? { status: 'city', city: saved } : { status: 'unknown' };
  }

  const city = nearestCity({ lat: position.coords.latitude, lon: position.coords.longitude });
  await setSetting<string | null>(CITY_KEY, city);
  return city ? { status: 'city', city } : { status: 'outside' };
}

export const getCity = async (): Promise<string | null> => {
  const place = await locate();
  return place.status === 'city' ? place.city : null;
};

/** Asks for the permission (call it from a tap). False when it was not given. */
export async function enableLocation(): Promise<{ granted: boolean; canAskAgain: boolean }> {
  const { granted, canAskAgain } = await Location.requestForegroundPermissionsAsync();
  if (granted) await setSetting<boolean>(OFF_KEY, false);
  return { granted, canAskAgain };
}

export async function disableWeather(): Promise<void> {
  await setSetting<boolean>(OFF_KEY, true);
  await setSetting<string | null>(CITY_KEY, null);
}

/** Someone who counts in a city's statistics moves along when they are in another city. */
export async function followStatisticsCity(token: string, city: string): Promise<void> {
  try {
    const mine = await api.myCity(token);
    if (mine.city && mine.city !== city) await api.setMyCity(token, city);
  } catch (error) {
    // Offline or an old server: the weather still counts.
    console.warn('Kota statistik belum ikut berganti', error);
  }
}

export type WeatherState =
  | { status: 'off' }
  | { status: 'unknown' }
  | { status: 'outside' }
  | { status: 'unavailable' }
  | { status: 'ready'; forecast: Forecast };

export async function loadWeather(): Promise<WeatherState> {
  const place = await locate();
  if (place.status !== 'city') return place;
  try {
    return { status: 'ready', forecast: await api.weather(place.city) };
  } catch {
    // Offline, an old server, or Healthify down: the rest of Teduh does not depend on it.
    return { status: 'unavailable' };
  }
}

/**
 * Words for the coming days. It describes the forecast and what days like that can feel like,
 * without claiming anything about the user.
 */
export function getWeatherInsightCopy({ days, rainyDays, humidDays }: Forecast): { title: string; body: string } {
  // Healthify counts a day with 10 mm of rain or more, which is not yet "heavy" rain.
  const humid = humidDays > 0 ? `, ${humidDays} hari terasa lembap` : '';
  if (rainyDays >= 4) {
    return {
      title: 'Minggu yang cenderung basah',
      body: `${rainyDays} dari ${days} hari diperkirakan cukup basah${humid}. Hari mendung dan tertahan di dalam bisa membuat energi dan suasana hati melambat. Wajar kalau kamu ingin jeda sebentar.`,
    };
  }
  if (rainyDays >= 2) {
    return {
      title: 'Cuacanya berganti-ganti',
      body: `${rainyDays} dari ${days} hari diperkirakan cukup basah${humid}. Atur tenagamu senyamannya mengikuti hari.`,
    };
  }
  const rain = rainyDays === 0 ? `${days} hari ke depan diperkirakan tidak terlalu basah` : `Hanya 1 dari ${days} hari diperkirakan cukup basah`;
  return {
    title: 'Langit cenderung bersahabat',
    body: `${rain}${humid}. Kalau sedang ingin, ini bisa jadi kesempatan keluar sebentar dan menghirup udara segar.`,
  };
}
