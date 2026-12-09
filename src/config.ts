/**
 * Address of the Teduh microservice, for example https://teduh.stei.site/api.
 * Set EXPO_PUBLIC_API_URL in .env (see .env.example). When it is empty the app still works
 * offline and only the account features say that the server is not set up.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');

/** Healthify, the medicine cabinet of group K02, for the optional link on the Profil tab. */
export const HEALTHIFY_URL = (process.env.EXPO_PUBLIC_HEALTHIFY_URL || 'https://healthify.stei.site/api')
  .trim()
  .replace(/\/+$/, '');

/** TidurKu, the sleep tracker of group nomtan, for the optional link on the Wawasan screen. */
export const TIDURKU_URL = (process.env.EXPO_PUBLIC_TIDURKU_URL || 'https://nomtan.stei.fun/api')
  .trim()
  .replace(/\/+$/, '');
