import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import cors from 'cors';
import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';

import { requireAdmin, requireAuth } from './auth.js';
import { adminRoutes } from './routes/admin.js';
import { assistRoutes } from './routes/assist.js';
import { authRoutes } from './routes/auth.js';
import { consentRoutes } from './routes/consents.js';
import { emailVerificationAuthedRoutes, emailVerificationRoutes } from './routes/emailVerification.js';
import { federationAuthedRoutes, federationPublicRoutes } from './routes/federation.js';
import { copingRoutes } from './routes/coping.js';
import { meRoutes } from './routes/me.js';
import { moodRoutes } from './routes/mood.js';
import { passwordChangeRoutes, passwordResetRoutes } from './routes/password.js';
import { partnerRoutes } from './routes/partner.js';
import { sleepCityRoutes } from './routes/sleepCity.js';
import { weatherRoutes } from './routes/weather.js';
import { who5Routes } from './routes/who5.js';
import { createFederation } from './services/federation.js';
import { createAssistant } from './services/gemini.js';
import { createMailer } from './services/mailer.js';
import { swaggerCss, swaggerLightOnly } from './swaggerTheme.js';
import { errorHandler, HttpError } from './utils/errors.js';

const OPENAPI_PATH = fileURLToPath(new URL('../openapi.yaml', import.meta.url));
const MASCOT_PATH = fileURLToPath(new URL('./assets/maskot.svg', import.meta.url));

/** Builds the Express app. `db` and `config` are passed in so tests can use an in-memory database. */
export function createApp({
  db,
  config,
  assistant = createAssistant(config),
  mailer = createMailer(config),
  federation = createFederation(config),
}) {
  const app = express();
  const ctx = { db, config, assistant, mailer, federation };

  // Behind Nginx and the Cloudflare tunnel, so the real client IP comes from the proxy header.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors());
  app.use(express.json({ limit: '100kb' }));

  const api = Router();

  // Rate limit for everything except the partner API, which has its own per-key limit (FR-07).
  const ipLimiter = rateLimit({
    windowMs: 60_000,
    limit: config.ipRateLimitPerMinute,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    validate: false,
    handler: (_req, _res, next) =>
      next(new HttpError(429, 'RATE_LIMITED', 'Terlalu banyak permintaan. Coba lagi sebentar.')),
  });

  // Public: health, docs, partner API (own auth), login and weather.
  api.get('/health', (_req, res) => {
    db.prepare('SELECT 1').get();
    res.json({ status: 'ok', service: 'teduh-core', time: new Date().toISOString() });
  });

  const spec = YAML.parse(readFileSync(OPENAPI_PATH, 'utf8'));
  api.get('/openapi.yaml', (_req, res) => res.type('text/yaml').send(readFileSync(OPENAPI_PATH, 'utf8')));
  // The mascot of the docs page: in its header (swaggerTheme.js) and as the icon of the browser tab.
  const mascot = readFileSync(MASCOT_PATH);
  api.get('/docs/maskot.svg', (_req, res) => {
    res.type('image/svg+xml').set('Cache-Control', 'public, max-age=86400').send(mascot);
  });
  api.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(spec, {
      customSiteTitle: 'Teduh API',
      customfavIcon: '/api/docs/maskot.svg',
      customCss: swaggerCss,
      customJsStr: swaggerLightOnly,
      swaggerOptions: { persistAuthorization: true, defaultModelsExpandDepth: 0 },
    }),
  );

  api.use('/partner', partnerRoutes(ctx));

  api.use(ipLimiter);
  api.use(federationPublicRoutes(ctx));
  api.use(emailVerificationRoutes(ctx));
  api.use(authRoutes(ctx));
  api.use(passwordResetRoutes(ctx));
  api.use(weatherRoutes(ctx));
  api.use(sleepCityRoutes(ctx));

  // Everything below needs a logged-in user.
  const authed = Router();
  authed.use(requireAuth(config, db));
  authed.use(federationAuthedRoutes(ctx));
  authed.use(emailVerificationAuthedRoutes(ctx));
  authed.use(meRoutes(ctx));
  authed.use(passwordChangeRoutes(ctx));
  authed.use(moodRoutes(ctx));
  authed.use(who5Routes(ctx));
  authed.use(copingRoutes(ctx));
  authed.use(assistRoutes(ctx));
  authed.use(consentRoutes(ctx));
  authed.use('/admin', requireAdmin);
  authed.use(adminRoutes(ctx));
  api.use(authed);

  app.use('/api', api);

  app.use((_req, _res, next) => next(new HttpError(404, 'NOT_FOUND', 'Endpoint tidak ditemukan.')));
  app.use(errorHandler);
  return app;
}
