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
  /** Gemini, used only by POST /coping/assist. Without a key the normal recommendation is used. */
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  geminiTimeoutMs: Number(process.env.GEMINI_TIMEOUT_MS ?? 9000),
  /** AI suggestions one user may ask for, to protect the free quota. */
  aiPerMinute: Number(process.env.AI_PER_MINUTE ?? 5),
  aiPerDay: Number(process.env.AI_PER_DAY ?? 30),
  /** Healthify (another group), used only by GET /weather. Without a key there is no weather. */
  healthifyUrl: (process.env.HEALTHIFY_URL || 'https://healthify.stei.site/api').replace(/\/+$/, ''),
  healthifyApiKey: process.env.HEALTHIFY_API_KEY ?? '',
  /** TidurKu (another group), used only by GET /sleep-city. Without a key there is no city sleep score. */
  tidurkuUrl: (process.env.TIDURKU_URL || 'https://nomtan.stei.fun/api').replace(/\/+$/, ''),
  tidurkuApiKey: process.env.TIDURKU_API_KEY ?? '',
  /** Public address of this service, used in the link of the verification email. */
  publicUrl: (process.env.PUBLIC_URL || 'https://teduh.stei.site').replace(/\/+$/, ''),
  /**
   * Email: Gmail (GMAIL_USER + GMAIL_APP_PASSWORD) or else Resend (RESEND_API_KEY) sends the verification email;
   * with neither it is only logged (not in production). Google shows the app password in groups of four.
   */
  gmailUser: (process.env.GMAIL_USER ?? '').trim(),
  gmailAppPassword: (process.env.GMAIL_APP_PASSWORD ?? '').replace(/\s+/g, ''),
  resendApiKey: process.env.RESEND_API_KEY ?? '',
  mailFrom: process.env.MAIL_FROM || 'Teduh <onboarding@resend.dev>',
  /**
   * Shared account (federation). The signing key comes from FEDERATION_PRIVATE_KEY (PEM), else from a file
   * that is created next to the database on first start in production; otherwise it is a throwaway key.
   */
  federationPrivateKey: process.env.FEDERATION_PRIVATE_KEY ?? '',
  federationKeyPath:
    process.env.FEDERATION_KEY_PATH ||
    (isProduction ? `${(process.env.DB_PATH ?? './data/teduh.db').replace(/[\\/][^\\/]*$/, '')}/federation-key.pem` : ''),
  /** Calls per minute for POST /auth/federated, per IP address and per subject. */
  federationPerMinute: Number(process.env.FEDERATION_PER_MINUTE ?? 10),
  /** The aggregate index is hidden for groups smaller than this (FR-18). */
  minAggregateGroup: 5,
};
