import { api } from './apiClient';
import type { CitySleep } from './api';
import { getCity } from './weatherService';

/**
 * How people sleep in the user's city, from TidurKu (another group) through the Teduh server. It
 * uses the city of the weather card, so there is nothing extra to set up and nothing about the user
 * is sent. TidurKu only gives a number once enough people are counted, so most of the time there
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

/** One plain sentence. It is a number about the city, not a statement about the user. */
export function describeCitySleep({ name, averageScore, sampleSize }: CitySleep): string {
  return `Rata-rata skor tidur di ${name} sekitar ${Math.round(averageScore)}, dari ${sampleSize} pengguna TidurKu.`;
}
