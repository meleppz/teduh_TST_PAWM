import { API_URL, HEALTHIFY_URL, TIDURKU_URL } from '@/config';

import { ApiError, type FederationApp } from './api';
import { api } from './apiClient';
import { loadAuth } from './authStorage';
import { partnerRequest } from './partnerRequest';
import { getSetting, setSetting } from './settingsService';

/**
 * Shared account: after the user agreed, Teduh asks its own server for a two-minute proof of who they
 * are, and Healthify or TidurKu swaps that proof for their own login. No password moves between apps,
 * and when the other app does not support it yet, nothing breaks: the normal login form stays.
 */

const NAMES: Record<FederationApp, string> = { healthify: 'Healthify', tidurku: 'TidurKu' };
const BASES: Record<FederationApp, string> = { healthify: HEALTHIFY_URL, tidurku: TIDURKU_URL };
const DAY_MS = 24 * 60 * 60 * 1000;

const flagKey = (app: FederationApp) => `federation.${app}`;

/** Whether this account chose to be logged in to that app automatically (kept per account on the phone). */
export const isViaTeduhOn = (app: FederationApp) => getSetting<boolean>(flagKey(app), false);
export const setViaTeduhFlag = (app: FederationApp, on: boolean) => setSetting<boolean>(flagKey(app), on);

export type PartnerLink = { token: string; email: string; expiresAt: number };

export type ViaTeduh =
  | { status: 'ok'; link: PartnerLink }
  /** The other app already has an account with this email: its password is asked for, once. */
  | { status: 'needsPassword' }
  | { status: 'wrongPassword' }
  /** The other app cannot do this yet, or did not answer. The normal login still works. */
  | { status: 'unavailable' }
  /** Not signed in to Teduh, or the user did not turn this on. */
  | { status: 'off' };

type Reply = {
  accessToken?: unknown;
  access_token?: unknown;
  expiresIn?: unknown;
  user?: { email?: unknown };
};

/** Logs in to Healthify or TidurKu with the Teduh account. `password` only when they asked for it. */
export async function loginViaTeduh(
  app: FederationApp,
  password?: string,
  now: Date = new Date(),
): Promise<ViaTeduh> {
  const { token, user } = await loadAuth();
  if (!token || !API_URL) return { status: 'off' };

  let proof: string;
  try {
    proof = (await api.federationToken(token, app)).token;
  } catch (error) {
    return error instanceof ApiError && error.status === 403 ? { status: 'off' } : { status: 'unavailable' };
  }

  try {
    const reply = await partnerRequest<Reply>(NAMES[app], `${BASES[app]}/auth/federated`, {
      body: { token: proof, ...(password ? { password } : {}) },
    });
    const access = reply.accessToken ?? reply.access_token;
    if (typeof access !== 'string' || !access) return { status: 'unavailable' };
    const seconds = typeof reply.expiresIn === 'number' && reply.expiresIn > 0 ? reply.expiresIn : null;
    const email = typeof reply.user?.email === 'string' ? reply.user.email : (user?.email ?? '');
    return {
      status: 'ok',
      link: { token: access, email, expiresAt: now.getTime() + (seconds ? seconds * 1000 : DAY_MS) },
    };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 409 && error.code === 'LINK_REQUIRES_PASSWORD') return { status: 'needsPassword' };
      if (error.status === 401 && password) return { status: 'wrongPassword' };
    }
    return { status: 'unavailable' };
  }
}

/** Stops the automatic login (here and on the Teduh server). Never throws: it is best effort. */
export async function turnOffViaTeduh(app: FederationApp): Promise<void> {
  await setViaTeduhFlag(app, false);
  const { token } = await loadAuth();
  if (!token) return;
  try {
    await api.setFederation(token, app, false);
  } catch (error) {
    console.warn('Penautan otomatis belum bisa dimatikan di server', error);
  }
}
