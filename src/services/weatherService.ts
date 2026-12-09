import { api } from './apiClient';
import type { Forecast } from './api';
import { getSetting, setSetting } from './settingsService';

/**
 * Weather of the coming days. The phone asks the Teduh server, which asks Healthify (another
 * group). The user picks a city from a list: no location permission and nothing about the user.
 */

const CITY_KEY = 'weather.city';

/** Same ids as the server's list (backend/src/routes/weather.js). */
export const CITIES = [
  { id: 'bandung', name: 'Bandung' },
  { id: 'jatinangor', name: 'Jatinangor' },
  { id: 'jakarta', name: 'Jakarta' },
  { id: 'bogor', name: 'Bogor' },
  { id: 'depok', name: 'Depok' },
  { id: 'cirebon', name: 'Cirebon' },
  { id: 'semarang', name: 'Semarang' },
  { id: 'yogyakarta', name: 'Yogyakarta' },
  { id: 'surabaya', name: 'Surabaya' },
  { id: 'malang', name: 'Malang' },
  { id: 'denpasar', name: 'Denpasar' },
  { id: 'medan', name: 'Medan' },
  { id: 'palembang', name: 'Palembang' },
  { id: 'balikpapan', name: 'Balikpapan' },
  { id: 'makassar', name: 'Makassar' },
];

export const getCity = () => getSetting<string | null>(CITY_KEY, null);

/** Null turns the weather off. */
export const setCity = (id: string | null) => setSetting<string | null>(CITY_KEY, id);

export type WeatherState =
  | { status: 'noCity' }
  | { status: 'unavailable' }
  | { status: 'ready'; forecast: Forecast };

export async function loadWeather(): Promise<WeatherState> {
  const city = await getCity();
  if (!city) return { status: 'noCity' };
  try {
    return { status: 'ready', forecast: await api.weather(city) };
  } catch {
    // Offline, an old server, or Healthify down: the rest of Teduh does not depend on it.
    return { status: 'unavailable' };
  }
}

/** Repeats the forecast. It does not claim anything about how weather affects the user. */
export function describeForecast({ days, rainyDays, humidDays }: Forecast): string {
  // Healthify counts a day with 10 mm of rain or more, which is not yet "heavy" rain.
  const rain =
    rainyDays === 0
      ? `${days} hari ke depan diperkirakan tidak terlalu basah`
      : `${rainyDays} dari ${days} hari ke depan diperkirakan cukup basah`;
  const humid = humidDays === 0 ? '' : `, ${humidDays} hari terasa lembap`;
  // More than half the days wet: point to something that can be done indoors.
  const indoors = rainyDays * 2 > days ? ' Kalau tertahan di dalam, ada latihan singkat di tab Coping.' : '';
  return `${rain}${humid}.${indoors}`;
}
