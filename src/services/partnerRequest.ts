import { ApiError, NetworkError } from './api';

/** Shared by the optional links to other groups' services (TidurKu, Healthify). */

const TIMEOUT_MS = 10_000;

/** A GET, or a JSON POST when there is a body. `name` is only used in error messages. */
export async function partnerRequest<T>(
  name: string,
  url: string,
  options: { token?: string; body?: unknown } = {},
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  let payload: unknown = null;
  try {
    response = await fetch(url, {
      method: options.body === undefined ? 'GET' : 'POST',
      headers: {
        Accept: 'application/json',
        ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
    try {
      payload = await response.json();
    } catch {
      // An error page that is not JSON is handled below.
    }
  } catch {
    throw new NetworkError('OFFLINE', `${name} tidak bisa dihubungi.`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    // Some services answer { code }, the shared-account contract answers { error: { code } }.
    const body = payload as { code?: string; error?: { code?: string } } | null;
    throw new ApiError(response.status, body?.error?.code ?? body?.code ?? 'UNKNOWN', `${name} menjawab ${response.status}.`);
  }
  if (payload === null) throw new ApiError(response.status, 'UNKNOWN', `Balasan ${name} tidak terbaca.`);
  return payload as T;
}
