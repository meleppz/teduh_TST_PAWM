const isProduction = process.env.NODE_ENV === 'production';

function secret() {
  const value = process.env.JWT_SECRET;
  if (value) return value;
  if (isProduction) throw new Error('JWT_SECRET must be set in production (see .env.example).');
  return 'dev-only-secret-change-me';
}

/** All settings come from environment variables, so no secret ever lives in the repository. */
export const config = {
  isProduction,
  port: Number(process.env.PORT ?? 3000),
  jwtSecret: secret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  dbPath: process.env.DB_PATH ?? './data/teduh.db',
  /** Minutes ahead of UTC used to decide which "day" a check-in belongs to (420 = WIB). */
  tzOffsetMinutes: Number(process.env.TZ_OFFSET_MINUTES ?? 420),
  /** Admin account created at startup when both values are set. */
  adminEmail: process.env.ADMIN_EMAIL ?? '',
  adminPassword: process.env.ADMIN_PASSWORD ?? '',
  /** Calls per minute allowed for one partner API key (FR-07). */
  partnerRateLimitPerMinute: Number(process.env.PARTNER_RATE_LIMIT ?? 60),
  /** Calls per minute allowed for one IP address on every other endpoint. */
  ipRateLimitPerMinute: Number(process.env.IP_RATE_LIMIT ?? 120),
  /** The aggregate index is hidden for groups smaller than this (FR-18). */
  minAggregateGroup: 5,
};
