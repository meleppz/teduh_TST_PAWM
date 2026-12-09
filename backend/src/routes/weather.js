import { Router } from 'express';

import { HttpError, notFound } from '../utils/errors.js';

/** The cities the app offers. Only these coordinates are ever sent to Healthify. */
export const CITIES = {
  bandung: { name: 'Bandung', lat: -6.91, lon: 107.61 },
  jatinangor: { name: 'Jatinangor', lat: -6.93, lon: 107.77 },
  jakarta: { name: 'Jakarta', lat: -6.2, lon: 106.82 },
  bogor: { name: 'Bogor', lat: -6.6, lon: 106.8 },
  depok: { name: 'Depok', lat: -6.4, lon: 106.82 },
  cirebon: { name: 'Cirebon', lat: -6.71, lon: 108.56 },
  semarang: { name: 'Semarang', lat: -6.97, lon: 110.42 },
  yogyakarta: { name: 'Yogyakarta', lat: -7.8, lon: 110.36 },
  surabaya: { name: 'Surabaya', lat: -7.26, lon: 112.75 },
  malang: { name: 'Malang', lat: -7.98, lon: 112.63 },
  denpasar: { name: 'Denpasar', lat: -8.65, lon: 115.22 },
  medan: { name: 'Medan', lat: 3.59, lon: 98.67 },
  palembang: { name: 'Palembang', lat: -2.99, lon: 104.76 },
  balikpapan: { name: 'Balikpapan', lat: -1.27, lon: 116.83 },
  makassar: { name: 'Makassar', lat: -5.15, lon: 119.43 },
};

const TIMEOUT_MS = 8000;
/** A seven-day forecast changes slowly, and Healthify also runs on a small device. */
const CACHE_MS = 30 * 60_000;

const unavailable = () => new HttpError(503, 'WEATHER_UNAVAILABLE', 'Data cuaca belum tersedia.');

const isCount = (value) => Number.isInteger(value) && value >= 0;

/**
 * Weather of the coming days, from Healthify (the medicine app of another group). The API key stays
 * on this server. Healthify gets a city's coordinates and nothing about the user, so no login is
 * needed here and guests can use it too. Their health risk score is not passed on.
 */
export function weatherRoutes({ config }) {
  const router = Router();
  const cache = new Map();

  async function fetchForecast({ lat, lon }) {
    if (!config.healthifyApiKey) throw unavailable();
    try {
      const response = await fetch(`${config.healthifyUrl}/public/risk?lat=${lat}&lon=${lon}`, {
        headers: { Accept: 'application/json', 'X-API-Key': config.healthifyApiKey },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`HTTP_${response.status}`);
      const body = await response.json();
      const { rainy_days: rainyDays, humid_days: humidDays, horizon_days: days } = body;
      if (![rainyDays, humidDays, days].every(isCount) || days === 0) throw new Error('BAD_REPLY');
      return { days, rainyDays, humidDays };
    } catch (error) {
      // Only the reason: never the key.
      console.warn('Healthify weather unavailable:', error?.message ?? error?.name);
      throw unavailable();
    }
  }

  router.get('/weather', async (req, res) => {
    const id = String(req.query.city ?? '');
    if (!Object.hasOwn(CITIES, id)) throw notFound('Kota tidak ada di daftar.');

    let entry = cache.get(id);
    if (!entry || Date.now() - entry.at >= CACHE_MS) {
      entry = { at: Date.now(), forecast: await fetchForecast(CITIES[id]) };
      cache.set(id, entry);
    }
    res.json({ city: id, name: CITIES[id].name, ...entry.forecast, source: 'Healthify' });
  });

  return router;
}
