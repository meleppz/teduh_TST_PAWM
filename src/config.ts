/**
 * Address of the Teduh microservice, for example https://teduh.stei.site/api.
 * Set EXPO_PUBLIC_API_URL in .env (see .env.example). When it is empty the app still works
 * offline and only the account features say that the server is not set up.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
