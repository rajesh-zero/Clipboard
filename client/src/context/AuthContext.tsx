import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';
import type { AuthConfig, User } from '../types';

interface AuthContextValue {
  user: User | null;
  authConfig: AuthConfig;
  loading: boolean;
  continueAuth: (email: string, passcode: string) => Promise<{ isNewUser: boolean }>;
  login: (email: string, passcode: string) => Promise<void>;
  register: (email: string, passcode: string, displayName?: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authConfig, setAuthConfig] = useState<AuthConfig>({ allowRegistration: true });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const [configRes, meRes] = await Promise.allSettled([
          api.getAuthConfig(),
          api.getMe(),
        ]);

        if (!active) return;

        if (configRes.status === 'fulfilled') {
          setAuthConfig(configRes.value);
        }
        if (meRes.status === 'fulfilled') {
          setUser(meRes.value.user);
        } else {
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const continueAuth = useCallback(async (email: string, passcode: string) => {
    const res = await api.continueAuth(email, passcode);
    setUser(res.user);
    return { isNewUser: res.isNewUser };
  }, []);

  const login = useCallback(async (email: string, passcode: string) => {
    const res = await api.login(email, passcode);
    setUser(res.user);
  }, []);

  const register = useCallback(
    async (email: string, passcode: string, displayName?: string) => {
      const res = await api.register(email, passcode, displayName);
      setUser(res.user);
    },
    []
  );

  const logout = useCallback(async () => {
    await api.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authConfig,
        loading,
        continueAuth,
        login,
        register,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
