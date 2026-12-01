import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { API_URL } from '@/config';
import { ApiError, type AuthUser } from '@/services/api';
import { api } from '@/services/apiClient';
import { clearSession, loadAuth, saveSession, saveUser, setGuest } from '@/services/authStorage';
import { cancelAllReminders } from '@/services/reminderService';

/**
 * loading: reading the saved session.
 * signedOut: show the login screen.
 * guest: using Teduh without an account (everything stays on the phone).
 * signedIn: logged in with a Teduh account.
 */
export type AuthStatus = 'loading' | 'signedOut' | 'guest' | 'signedIn';

type AuthValue = {
  status: AuthStatus;
  user: AuthUser | null;
  token: string | null;
  /** The name to greet, or an empty string when there is none. */
  displayName: string;
  signIn: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  continueAsGuest: () => Promise<void>;
  /** Leave guest mode to reach the login screen again. Local data stays on the phone. */
  leaveGuest: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const finishSignOut = useCallback(async () => {
    await clearSession();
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

      if (saved.token && saved.user) {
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
        setStatus(saved.guest ? 'guest' : 'signedOut');
      }
    })();
    return () => {
      active = false;
    };
  }, [finishSignOut]);

  const startSession = useCallback(async (response: { token: string; user: AuthUser }) => {
    await saveSession(response.token, response.user);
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

  const continueAsGuest = useCallback(async () => {
    await setGuest(true);
    setStatus('guest');
  }, []);

  const leaveGuest = useCallback(async () => {
    await setGuest(false);
    setStatus('signedOut');
  }, []);

  const signOut = useCallback(async () => {
    await finishSignOut();
    // Reminders belong to the person who set them; the next person sets their own.
    await cancelAllReminders();
  }, [finishSignOut]);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      user,
      token,
      displayName: user?.displayName ?? '',
      signIn,
      register,
      signOut,
      continueAsGuest,
      leaveGuest,
    }),
    [status, user, token, signIn, register, signOut, continueAsGuest, leaveGuest],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>.');
  return value;
}
