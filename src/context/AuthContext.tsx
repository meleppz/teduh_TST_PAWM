import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { API_URL } from '@/config';
import { ApiError, type AuthUser } from '@/services/api';
import { api } from '@/services/apiClient';
import {
  clearSession,
  loadAuth,
  saveOnboarded,
  saveSession,
  saveUser,
  setGuest,
} from '@/services/authStorage';
import { claimGuestData, deleteOwnerDatabase, switchDatabaseOwner } from '@/services/db';
import { forgetHealthifyToken } from '@/services/healthifyService';
import { cancelAllReminders, syncReminders } from '@/services/reminderService';
import { enableSyncUnlessTurnedOff, requestSync, setSyncToken } from '@/services/syncService';
import { forgetTidurkuToken } from '@/services/tidurkuService';

/**
 * loading: reading the saved session.
 * signedOut: show the login screen.
 * guest: using Teduh without an account (everything stays on the phone).
 * signedIn: logged in with a Teduh account.
 */
export type AuthStatus = 'loading' | 'signedOut' | 'guest' | 'signedIn';

type AuthValue = {
  status: AuthStatus;
  /** False until the introduction was seen: a new phone starts there, before the login screen. */
  onboarded: boolean;
  finishOnboarding: () => Promise<void>;
  /** Shows the introduction again (used from a development-only button). */
  replayOnboarding: () => void;
  user: AuthUser | null;
  token: string | null;
  /** The name to greet, or an empty string when there is none. */
  displayName: string;
  signIn: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Throws an ApiError or NetworkError and changes nothing when the server refuses. */
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  continueAsGuest: () => Promise<void>;
  /** Reads the profile from the server again (for example after the email was verified). Never throws. */
  refreshUser: () => Promise<void>;
  /** Leave guest mode to reach the login screen again. Local data stays on the phone. */
  leaveGuest: () => Promise<void>;
  /**
   * Deletes the account on the server, then everything this account kept on the phone, and signs
   * out. Needs a connection: it throws an ApiError or NetworkError and changes nothing when the
   * server could not delete the account.
   */
  deleteAccount: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [onboarded, setOnboarded] = useState(false);

  const finishSignOut = useCallback(async () => {
    await clearSession();
    // Back to the guest database: the next person never sees this account's data.
    await switchDatabaseOwner(null);
    setUser(null);
    setToken(null);
    setStatus('signedOut');
  }, []);

  // Restore the saved session. It works offline: the saved login is trusted until the server
  // says otherwise (a 401), so the app opens even without a connection.
  useEffect(() => {
    let active = true;
    (async () => {
      const saved = await loadAuth();
      if (!active) return;

      // A phone that already has a session used Teduh before: it skips the introduction.
      const hasSession = !!(saved.token && saved.user) || saved.guest;
      if (hasSession && !saved.onboarded) void saveOnboarded();
      setOnboarded(saved.onboarded || hasSession);

      if (saved.token && saved.user) {
        // Open this account's own data before any screen asks for it.
        await switchDatabaseOwner(saved.user.id);
        try {
          // Only does something on a phone that used Teduh before accounts had their own database.
          await claimGuestData();
        } catch (error) {
          console.warn('Data lama belum bisa dipindahkan', error);
        }
        if (!active) return;
        setToken(saved.token);
        setUser(saved.user);
        setStatus('signedIn');

        if (API_URL) {
          try {
            const fresh = await api.me(saved.token);
            if (!active) return;
            setUser(fresh);
            await saveUser(fresh);
          } catch (error) {
            // Expired or revoked login: ask for it again. Any other failure is ignored.
            if (error instanceof ApiError && error.status === 401 && active) await finishSignOut();
          }
        }
      } else {
        await switchDatabaseOwner(null);
        if (!active) return;
        setStatus(saved.guest ? 'guest' : 'signedOut');
      }
    })();
    return () => {
      active = false;
    };
  }, [finishSignOut]);

  // The optional backup (syncService) needs the login token. It catches up when the app opens,
  // after signing in, and whenever the app comes back to the front. It does nothing while the
  // backup is off.
  useEffect(() => {
    setSyncToken(token);
    if (!token) return;
    requestSync(0, { restore: true });
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') requestSync(0, { restore: true });
    });
    return () => subscription.remove();
  }, [token]);

  const startSession = useCallback(async (response: { token: string; user: AuthUser }) => {
    await saveSession(response.token, response.user);
    await switchDatabaseOwner(response.user.id);
    try {
      await claimGuestData();
    } catch (error) {
      // Signing in matters more than moving old guest data; it stays safe in the guest database.
      console.warn('Data tamu belum bisa dipindahkan', error);
    }
    // Before the token is set, so the first backup run already sees it.
    await enableSyncUnlessTurnedOff();
    // Reminders were switched off at sign-out: bring back the ones this account chose.
    void syncReminders();
    setToken(response.token);
    setUser(response.user);
    setStatus('signedIn');
  }, []);

  const signIn = useCallback(
    async (email: string, password: string) => startSession(await api.login(email.trim(), password)),
    [startSession],
  );

  const register = useCallback(
    async (email: string, password: string, displayName: string) =>
      startSession(await api.register(email.trim(), password, displayName.trim())),
    [startSession],
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!token) throw new Error('Belum masuk.');
      const response = await api.changePassword(token, currentPassword, newPassword);
      // The old token stopped working with the old password.
      await saveSession(response.token, response.user);
      setToken(response.token);
      setUser(response.user);
    },
    [token],
  );

  const continueAsGuest = useCallback(async () => {
    await setGuest(true);
    void syncReminders();
    setStatus('guest');
  }, []);

  const leaveGuest = useCallback(async () => {
    await setGuest(false);
    setStatus('signedOut');
  }, []);

  const refreshUser = useCallback(async () => {
    if (!token || !API_URL) return;
    try {
      const fresh = await api.me(token);
      setUser(fresh);
      await saveUser(fresh);
    } catch {
      // Offline or an old session: the saved profile stays.
    }
  }, [token]);

  const finishOnboarding = useCallback(async () => {
    await saveOnboarded();
    setOnboarded(true);
  }, []);

  const replayOnboarding = useCallback(() => setOnboarded(false), []);

  const signOut = useCallback(async () => {
    await finishSignOut();
    // Reminders belong to the person who set them; the next person sets their own.
    await cancelAllReminders();
  }, [finishSignOut]);

  const deleteAccount = useCallback(async () => {
    if (!token || !user) throw new Error('Belum masuk.');
    // The server goes first: if it cannot delete the account, nothing on the phone is touched.
    await api.deleteAccount(token);
    const userId = user.id;
    await finishSignOut();
    await cancelAllReminders();
    try {
      await forgetTidurkuToken(userId);
      await forgetHealthifyToken(userId);
      await deleteOwnerDatabase(userId);
    } catch (error) {
      console.warn('Data akun di ponsel belum bisa dihapus', error);
    }
  }, [token, user, finishSignOut]);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      onboarded,
      finishOnboarding,
      replayOnboarding,
      user,
      token,
      displayName: user?.displayName ?? '',
      signIn,
      register,
      signOut,
      changePassword,
      continueAsGuest,
      refreshUser,
      leaveGuest,
      deleteAccount,
    }),
    [
      status,
      onboarded,
      finishOnboarding,
      replayOnboarding,
      user,
      token,
      signIn,
      register,
      signOut,
      changePassword,
      continueAsGuest,
      refreshUser,
      leaveGuest,
      deleteAccount,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>.');
  return value;
}
