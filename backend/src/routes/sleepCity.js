import { Router } from 'express';

import { HttpError, notFound } from '../utils/errors.js';

import { CITIES } from './weather.js';

const TIMEOUT_MS = 8000;
/** The score of a city changes slowly, and TidurKu also runs on a small device. */
const CACHE_MS = 30 * 60_000;

const unavailable = () => new HttpError(503, 'SLEEP_UNAVAILABLE', 'Data tidur kota belum tersedia.');

/**
 * The average sleep score of a city, from TidurKu (the sleep app of another group). The API key
 * stays on this server. TidurKu only gets a city name and nothing about any Teduh user, so no
 * login is needed here. TidurKu itself decides when a city has enough people to show a number: until
 * then it says so and this endpoint answers 404, so the app can leave the card out.
 */
export function sleepCityRoutes({ config }) {
  const router = Router();
  const cache = new Map();

  /** The city's score, or null when TidurKu does not have enough data for it yet. */
  async function fetchScore(name) {
    if (!config.tidurkuApiKey) throw unavailable();
    try {
      const response = await fetch(`${config.tidurkuUrl}/public/aggregate/score?city=${encodeURIComponent(name)}`, {
        headers: { Accept: 'application/json', 'X-API-Key': config.tidurkuApiKey },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`HTTP_${response.status}`);
      const { averageScore, sampleSize, date } = await response.json();
      if (!Number.isFinite(averageScore) || !Number.isInteger(sampleSize) || sampleSize < 0 || typeof date !== 'string') {
        throw new Error('BAD_REPLY');
      }
      return { date, averageScore, sampleSize };
    } catch (error) {
      // Only the reason: never the key.
      console.warn('TidurKu city score unavailable:', error?.message ?? error?.name);
      throw unavailable();
    }
  }

  router.get('/sleep-city', async (req, res) => {
    const id = String(req.query.city ?? '');
    if (!Object.hasOwn(CITIES, id)) throw notFound('Kota tidak ada di daftar.');

    let entry = cache.get(id);
    if (!entry || Date.now() - entry.at >= CACHE_MS) {
      entry = { at: Date.now(), score: await fetchScore(CITIES[id].name) };
      cache.set(id, entry);
    }
    if (!entry.score) throw new HttpError(404, 'NOT_ENOUGH_DATA', 'Data tidur kota ini belum cukup.');
    res.json({ city: id, name: CITIES[id].name, ...entry.score, source: 'TidurKu' });
  });

  return router;
}
