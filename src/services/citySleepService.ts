import { api } from './apiClient';
import type { CitySleep } from './api';
import { getCity } from './weatherService';

/**
 * How people sleep in the user's city, from TidurKu (another group) through the Teduh server. It
 * uses the city of the weather card (found from the location), so there is nothing extra to set up
 * and only the city's name is sent. TidurKu only gives a number once enough people are counted, so most of the time there
 * can be nothing to show, and the card then stays out of sight.
 */
export type CitySleepState = { status: 'hidden' } | { status: 'ready'; sleep: CitySleep };

export async function loadCitySleep(): Promise<CitySleepState> {
  const city = await getCity();
  if (!city) return { status: 'hidden' };
  try {
    return { status: 'ready', sleep: await api.citySleep(city) };
  } catch {
    // Not enough data yet, offline, or TidurKu down: all the same to the user, nothing to show.
    return { status: 'hidden' };
  }
}

/**
 * Words for a city's average score. It is a number about the city, so the text says what a score
 * like this can go with and never judges the user's own sleep.
 */
export function getSleepInsightCopy(score: number, city: string): { title: string; body: string } {
  if (score < 65) {
    return {
      title: `Malam di ${city} sedang kurang nyenyak`,
      body: `Saat tidur kurang nyenyak, perasaan bisa terasa lebih berat atau sensitif. Kalau memungkinkan, beri dirimu ruang untuk istirahat lebih awal malam ini.`,
    };
  }
  if (score < 80) {
    return {
      title: `Tidur di ${city} cukup stabil`,
      body: `Skornya ada di tengah-tengah. Jam istirahat yang teratur bisa membantu suasana hati sehari-hari tetap seimbang.`,
    };
  }
  return {
    title: `Ritme tidur ${city} sedang baik`,
    body: `Banyak yang beristirahat dengan baik di sini. Tidur yang cukup sering membuat kita lebih lentur menghadapi hari.`,
  };
}
