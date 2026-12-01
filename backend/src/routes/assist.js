import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';

import { showsCrisisRisk } from '../services/crisis.js';
import { HttpError, parse } from '../utils/errors.js';

import { rankTechniques, toTechnique } from './coping.js';

const bodySchema = z.object({
  text: z.string().trim().min(1, 'Tulis ceritamu dulu.').max(500, 'Cerita maksimal 500 karakter.'),
  emotion: z.string().trim().max(30).optional().default(''),
});

// The AI only picks from the catalogue; these words in its sentences mean it went further.
const OFF_LIMITS = /\b(obat|dosis|resep|antidepresan|diagnos\w*|gangguan|depresi|terapi|bipolar|skizofrenia)\b/i;

const SAFE_MESSAGE = 'Makasih sudah cerita. Coba satu latihan ini dulu, pelan-pelan saja.';

const clip = (value, max) => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value);

/**
 * "Mau cerita sedikit?": the user writes a short complaint and gets one coping technique.
 *
 * Safety order: consent and age → crisis words (never sent to the AI) → rate limit → AI →
 * check the answer → otherwise fall back to the normal recommendation.
 * The user's text is never stored and never logged.
 */
export function assistRoutes({ db, config, assistant }) {
  const router = Router();

  const limit = (windowMs, max) =>
    rateLimit({
      windowMs,
      limit: max,
      keyGenerator: (req) => req.user.id,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      validate: false,
      handler: (_req, _res, next) =>
        next(new HttpError(429, 'RATE_LIMITED', 'Batas fitur cerita sudah tercapai. Coba lagi nanti.')),
    });

  function screen(req, res, next) {
    if (req.body?.consent !== true || req.body?.adult !== true) {
      throw new HttpError(
        400,
        'CONSENT_REQUIRED',
        'Fitur ini perlu persetujuanmu dan hanya untuk usia 18 tahun ke atas.',
      );
    }
    req.story = parse(bodySchema, req.body);
    // Checked before the rate limit, so help is never held back by a used-up quota.
    if (showsCrisisRisk(req.story.text)) return res.json({ kind: 'crisis' });
    return next();
  }

  router.post(
    '/coping/assist',
    screen,
    limit(60_000, config.aiPerMinute),
    limit(24 * 60 * 60_000, config.aiPerDay),
    async (req, res) => {
      const { text, emotion } = req.story;
      const { ranked, stats } = rankTechniques(db, req.user.id, emotion);

      if (assistant.available) {
        try {
          const reply = await assistant.suggest({ text, emotion, techniques: ranked });
          if (reply.risk) return res.json({ kind: 'crisis' });

          const technique = ranked.find((t) => t.id === reply.techniqueId);
          if (technique) {
            const unsafe = OFF_LIMITS.test(`${reply.message} ${reply.reason}`) || !reply.message.trim();
            return res.json({
              kind: 'suggestion',
              source: 'ai',
              technique: toTechnique(technique),
              message: unsafe ? SAFE_MESSAGE : clip(reply.message.trim(), 280),
              reason: unsafe ? '' : clip(reply.reason.trim(), 200),
            });
          }
        } catch (error) {
          // Only the error code: never the user's text.
          console.warn('AI suggestion unavailable:', error?.code ?? error?.name ?? 'unknown');
        }
      }

      const best = ranked[0];
      return res.json({
        kind: 'suggestion',
        source: 'fallback',
        technique: toTechnique(best),
        message: SAFE_MESSAGE,
        reason: stats.has(best.id)
          ? 'Dari riwayatmu, latihan ini yang paling membantu.'
          : 'Latihan pembuka yang ringan.',
      });
    },
  );

  return router;
}
