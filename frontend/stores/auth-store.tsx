'use client';

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { apiFetch } from '@/lib/api-client';
import type { AuthResponse, AuthUser, Membership } from '@/types/api';

interface AuthContextValue {
  token: string | null;
  user: AuthUser | null;
  memberships: Membership[];
  isReady: boolean;
  setSession: (auth: AuthResponse) => void;
  switchTenant: (tenantId: string) => Promise<void>;
  logout: () => void;
}

const STORAGE_KEY = 'rag_auth_session';
const listeners = new Set<() => void>();
const AuthContext = createContext<AuthContextValue | null>(null);

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  window.addEventListener('storage', callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener('storage', callback);
  };
}

function getSnapshot(): string | null {
  return window.localStorage.getItem(STORAGE_KEY);
}

function getServerSnapshot(): string | null {
  return null;
}

function notifyListeners(): void {
  listeners.forEach((fn) => fn());
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const rawSession = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  const parsed = useMemo<AuthResponse | null>(() => {
    if (!rawSession) return null;
    try {
      return JSON.parse(rawSession) as AuthResponse;
    } catch {
      return null;
    }
  }, [rawSession]);

  const setSession = useCallback((auth: AuthResponse) => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(auth));
    notifyListeners();
  }, []);

  const logout = useCallback(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    notifyListeners();
  }, []);

  const accessToken = parsed?.accessToken ?? null;
  const switchTenant = useCallback(
    async (tenantId: string) => {
      if (!accessToken) return;
      const next = await apiFetch<AuthResponse>('/auth/switch-tenant', {
        method: 'POST',
        token: accessToken,
        body: JSON.stringify({ tenantId }),
      });
      setSession(next);
    },
    [accessToken, setSession],
  );

  const value = useMemo(
    () => ({
      token: parsed?.accessToken ?? null,
      user: parsed?.user ?? null,
      memberships: parsed?.memberships ?? [],
      isReady: hydrated,
      setSession,
      switchTenant,
      logout,
    }),
    [parsed, hydrated, setSession, switchTenant, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
