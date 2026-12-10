/**
 * Client for the Teduh microservice. It uses only `fetch`, so it can run anywhere.
 * Every call has a timeout and ends in either data, an ApiError (the server answered with an
 * error) or a NetworkError (no answer), so screens never have to guess what went wrong.
 */

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  /** Missing in a profile saved before email verification existed: that reads as "unknown". */
  emailVerified?: boolean;
  /** False for an account born through the shared login that has not set a password yet. */
  hasPassword?: boolean;
};

/** The other apps this account may log in to by itself (shared account). */
export type FederationApp = 'healthify' | 'tidurku';
export type FederationState = { apps: { app: FederationApp; enabled: boolean; connectedHere: boolean }[] };

export type AuthResponse = { token: string; user: AuthUser };

export type AssistResponse =
  | { kind: 'crisis' }
  | {
      kind: 'suggestion';
      /** "fallback" when the AI was not available and the normal ranking was used. */
      source: 'ai' | 'fallback';
      technique: { id: string; name: string; minutes: number; description: string; kind: 'guided' | 'journal' };
      message: string;
      reason: string;
    };

/** Weather of the coming days for one city. */
export type Forecast = {
  city: string;
  name: string;
  days: number;
  rainyDays: number;
  humidDays: number;
  source: string;
};

/** Average sleep score of one city, from TidurKu. Only exists once they have enough people. */
export type CitySleep = {
  city: string;
  name: string;
  date: string;
  averageScore: number;
  sampleSize: number;
  source: string;
};

/** A check-in as the server stores it. */
export type ServerMoodEntry = {
  id: number;
  mood: number;
  energy: number | null;
  emotions: string[];
  contexts: string[];
  day: string;
  createdAt: string;
  enteredAt?: string | null;
};

export type MoodEntryBody = {
  mood: number;
  energy: number | null;
  emotions: string[];
  contexts: string[];
};

/** A WHO-5 result as the server lists it (the answers are not sent back). */
export type ServerAssessment = { id: number; score: number; createdAt: string; low: boolean };

export type CopingSessionBody = {
  techniqueId: string;
  emotion: string;
  moodBefore: number;
  moodAfter: number | null;
  completed: boolean;
  recordedAt: string;
};

export class ApiError extends Error {
  status: number;
  code: string;
  details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class NetworkError extends Error {
  /** TIMEOUT, NOT_CONFIGURED or OFFLINE. */
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'NetworkError';
    this.code = code;
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string;
  /** Overrides the client's timeout for a slower call. */
  timeoutMs?: number;
};

export function createApiClient(baseUrl: string, { timeoutMs = 10_000 }: { timeoutMs?: number } = {}) {
  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'GET', body, token } = options;
    if (!baseUrl) {
      throw new NetworkError('NOT_CONFIGURED', 'Alamat server belum diatur.');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? timeoutMs);
    let response: Response;
    try {
      response = await fetch(baseUrl + path, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        throw new NetworkError('TIMEOUT', 'Server tidak menjawab tepat waktu.');
      }
      throw new NetworkError('OFFLINE', error instanceof Error ? error.message : 'Tidak ada koneksi.');
    } finally {
      clearTimeout(timer);
    }

    if (response.status === 204) return undefined as T;

    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      // A body that is not JSON (for example an error page from a proxy) is handled below.
    }

    if (!response.ok) {
      const error = (payload as { error?: { code?: string; message?: string; details?: unknown } } | null)?.error;
      throw new ApiError(
        response.status,
        error?.code ?? 'UNKNOWN',
        error?.message ?? `Server menjawab dengan status ${response.status}.`,
        error?.details,
      );
    }
    return payload as T;
  }

  return {
    login: (email: string, password: string) =>
      request<AuthResponse>('/auth/login', { method: 'POST', body: { email, password } }),

    register: (email: string, password: string, displayName: string) =>
      request<AuthResponse>('/auth/register', { method: 'POST', body: { email, password, displayName } }),

    /** Mails a link to set a new password. Always answers 202, so it reveals nothing. */
    forgotPassword: (email: string) =>
      request<{ message: string }>('/auth/password/forgot', { method: 'POST', body: { email } }),

    /** Ends every other login of this account; the answer carries the new token for this phone. */
    changePassword: (token: string, currentPassword: string, newPassword: string) =>
      request<AuthResponse>('/me/password', { method: 'PUT', token, body: { currentPassword, newPassword } }),

    /** No login: the answer is the same for everyone in that city. */
    weather: (city: string) => request<Forecast>(`/weather?city=${encodeURIComponent(city)}`),

    /** No login either. 404 until TidurKu has enough data for that city. */
    citySleep: (city: string) => request<CitySleep>(`/sleep-city?city=${encodeURIComponent(city)}`),

    me: (token: string) => request<AuthUser>('/me', { token }),

    /** The city the user shares for anonymous city statistics. Null: not sharing. */
    myCity: (token: string) => request<{ city: string | null }>('/me/city', { token }),

    setMyCity: (token: string, city: string | null) =>
      request<{ city: string | null }>('/me/city', { method: 'PUT', token, body: { city } }),

    deleteAccount: (token: string) => request<void>('/me', { method: 'DELETE', token }),

    /** Asks for the email verification link again. Always answers 202, so it reveals nothing. */
    requestEmailVerification: (token: string) =>
      request<{ message: string }>('/auth/email/verify/request', { method: 'POST', token }),

    /** Shared account: which apps the user agreed to be logged in to automatically. */
    federation: (token: string) => request<FederationState>('/me/federation', { token }),

    setFederation: (token: string, app: FederationApp, enabled: boolean) =>
      request<{ app: FederationApp; enabled: boolean }>(`/me/federation/${app}`, {
        method: enabled ? 'PUT' : 'DELETE',
        token,
      }),

    /** A two-minute proof of who the user is, for that app only. 403 NOT_LINKED until the user agreed. */
    federationToken: (token: string, audience: FederationApp) =>
      request<{ token: string; expiresIn: number }>('/auth/federation-token', {
        method: 'POST',
        token,
        body: { audience },
      }),

    // The calls below only run when the user turned on "Cadangkan ke server".

    /** `recordedAt` is the identity of a check-in: sending it again returns the stored one. */
    createMoodEntry: (token: string, body: MoodEntryBody & { recordedAt: string; enteredAt?: string }) =>
      request<ServerMoodEntry>('/mood-entries', { method: 'POST', token, body }),

    /** `changedAt` is when the change was made on the phone, which may be before it is sent. */
    updateMoodEntry: (token: string, id: number, body: MoodEntryBody & { changedAt?: string }) =>
      request<ServerMoodEntry>(`/mood-entries/${id}`, { method: 'PATCH', token, body }),

    deleteMoodEntry: (token: string, id: number, changedAt?: string) =>
      request<void>(`/mood-entries/${id}${changedAt ? `?changedAt=${encodeURIComponent(changedAt)}` : ''}`, {
        method: 'DELETE',
        token,
      }),

    listMoodEntries: (token: string) => request<ServerMoodEntry[]>('/mood-entries?limit=200', { token }),

    /** The server works out the score from the five answers. */
    createAssessment: (token: string, answers: number[]) =>
      request<ServerAssessment>('/who5', { method: 'POST', token, body: { answers } }),

    listAssessments: (token: string) => request<ServerAssessment[]>('/who5', { token }),

    createCopingSession: (token: string, body: CopingSessionBody) =>
      request<{ id: number }>('/coping/sessions', { method: 'POST', token, body }),

    /** The groups that can be given access to the well-being summary. */
    listConsentGroups: (token: string) => request<{ group: string }[]>('/consent-groups', { token }),

    listConsents: (token: string) => request<{ group: string; grantedAt: string }[]>('/consents', { token }),

    grantConsent: (token: string, group: string) =>
      request<{ group: string }>(`/consents/${encodeURIComponent(group)}`, { method: 'PUT', token }),

    revokeConsent: (token: string, group: string) =>
      request<void>(`/consents/${encodeURIComponent(group)}`, { method: 'DELETE', token }),

    /** Sends a short story to get one coping suggestion. Needs consent and age 18+. */
    copingAssist: (token: string, story: { text: string; emotion: string }) =>
      request<AssistResponse>('/coping/assist', {
        method: 'POST',
        token,
        body: { ...story, consent: true, adult: true },
        // The server itself waits up to 9 seconds for the AI.
        timeoutMs: 15_000,
      }),
  };
}

export type FieldErrors = Partial<Record<'email' | 'password' | 'displayName', string>>;

/** Turns any failure into a friendly Indonesian message, plus per-field messages for forms. */
export function describeError(error: unknown): { message: string; fields: FieldErrors } {
  if (error instanceof NetworkError) {
    if (error.code === 'NOT_CONFIGURED') {
      return { message: 'Alamat server belum diatur, jadi akun belum bisa dipakai.', fields: {} };
    }
    return {
      message: 'Tidak bisa terhubung ke server. Periksa internetmu atau coba lagi sebentar lagi.',
      fields: {},
    };
  }

  if (error instanceof ApiError) {
    switch (error.status) {
      case 400: {
        const fields: FieldErrors = {};
        if (Array.isArray(error.details)) {
          for (const item of error.details as { field?: string; message?: string }[]) {
            if (item.field === 'email' || item.field === 'password' || item.field === 'displayName') {
              fields[item.field] ??= item.message;
            }
          }
        }
        return { message: 'Ada isian yang belum sesuai.', fields };
      }
      case 401:
        return { message: 'Email atau kata sandi salah.', fields: {} };
      case 409:
        return { message: 'Email ini sudah terdaftar. Coba masuk.', fields: { email: 'Email sudah terdaftar.' } };
      case 429:
        return { message: 'Terlalu sering mencoba. Tunggu sebentar, lalu coba lagi.', fields: {} };
      default:
        if (error.status >= 500) {
          return { message: 'Server sedang bermasalah. Coba lagi sebentar lagi.', fields: {} };
        }
    }
  }

  return { message: 'Terjadi kesalahan. Coba lagi.', fields: {} };
}
