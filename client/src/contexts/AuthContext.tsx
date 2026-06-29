import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { AuthResponse, LoginResult, TwoFactorSetupResponse } from '@/types/auth';

import * as SecureStore from 'expo-secure-store';

import { api } from '@/lib';

const TOKEN_KEY = 'auth_token';
const REFRESH_TOKEN_KEY = 'auth_refresh_token';

// SecureStore is not available on web, fall back to in-memory storage
const storage = {
  async get(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      return null;
    }
    return SecureStore.getItemAsync(key);
  },
  async set(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      return;
    }
    await SecureStore.setItemAsync(key, value);
  },
  async remove(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
};

interface AuthUser {
  id: string;
  email: string;
  username?: string | null;
  role: string;
  name: string;
  twoFactorEnabled?: boolean;
}

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
}

function normalizeRole(role: string | null | undefined): 'player' | 'scout' | 'admin' {
  const normalized = String(role ?? '')
    .trim()
    .toLowerCase();

  if (normalized === 'scout' || normalized === 'admin') {
    return normalized;
  }

  return 'player';
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<LoginResult>;
  register: (body: {
    email: string;
    password: string;
    role: 'player' | 'scout';
    fullName?: string;
    dateOfBirth?: string;
    nationality?: string;
    position?: string;
    city?: string;
    country?: string;
    organization?: string;
    organizationType?: 'club' | 'agency' | 'independent';
    yearsExperience?: number;
    countriesCovered?: string[];
    heightCm?: number;
    weightKg?: number;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  verifyTwoFactor: (twoFactorToken: string, code: string) => Promise<AuthUser>;
  requestPasswordReset: (email: string) => Promise<void>;
  resetPassword: (tokenValue: string, newPassword: string) => Promise<void>;
  oauthLogin: (body: {
    provider: string;
    providerUserId?: string;
    idToken?: string;
    accessToken?: string;
    email?: string;
    name?: string;
  }) => Promise<AuthUser>;
  setTwoFactorEnabled: (enabled: boolean) => Promise<void>;
  startTwoFactorSetup: () => Promise<TwoFactorSetupResponse>;
  confirmTwoFactorSetup: (code: string) => Promise<void>;
  getTwoFactorStatus: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const persistTokens = useCallback(async (authToken: string, authRefreshToken?: string) => {
    await storage.set(TOKEN_KEY, String(authToken));

    if (authRefreshToken) {
      await storage.set(REFRESH_TOKEN_KEY, String(authRefreshToken));
    }
  }, []);

  const clearTokens = useCallback(async () => {
    await storage.remove(TOKEN_KEY);
    await storage.remove(REFRESH_TOKEN_KEY);
  }, []);

  const handleAuthResponse = useCallback(
    async (response: AuthResponse): Promise<AuthUser> => {
      const nextUser: AuthUser = {
        ...response.user,
        role: normalizeRole(response.user.role),
        twoFactorEnabled: response.user.twoFactorEnabled ?? false,
      };
      setUser(nextUser);
      setToken(response.token);
      setRefreshToken(response.refreshToken ?? null);
      await persistTokens(response.token, response.refreshToken);
      return nextUser;
    },
    [persistTokens],
  );

  // Restore session on mount
  useEffect(() => {
    (async () => {
      try {
        const savedToken = await storage.get(TOKEN_KEY);
        if (!savedToken) return;

        const me = await api.auth.me(savedToken);
        setUser({
          id: me.id,
          email: me.email,
          username: me.username,
          role: normalizeRole(me.role),
          name: me.name,
          twoFactorEnabled: me.twoFactorEnabled,
        });
        setToken(savedToken);

        const savedRefresh = await storage.get(REFRESH_TOKEN_KEY);
        setRefreshToken(savedRefresh);
      } catch {
        // Token expired or invalid — try refresh
        try {
          const savedRefresh = await storage.get(REFRESH_TOKEN_KEY);
          if (savedRefresh) {
            const response = await api.auth.refresh(savedRefresh);
            await handleAuthResponse(response);
          } else {
            await clearTokens();
          }
        } catch {
          await clearTokens();
        }
      } finally {
        setIsLoading(false);
      }
    })();
  }, [handleAuthResponse, clearTokens]);

  const login = useCallback(
    async (email: string, password: string): Promise<LoginResult> => {
      const response = await api.auth.login({ email, password });

      if (response.twoFactorRequired) {
        return {
          twoFactorRequired: true,
          twoFactorToken: response.twoFactorToken,
        };
      }

      const user = await handleAuthResponse(response);

      return { twoFactorRequired: false, user };
    },
    [handleAuthResponse],
  );

  const register = useCallback(
    async (body: {
      email: string;
      password: string;
      role: 'player' | 'scout';
      fullName?: string;
      dateOfBirth?: string;
      nationality?: string;
      position?: string;
      city?: string;
      country?: string;
      organization?: string;
      organizationType?: 'club' | 'agency' | 'independent';
      yearsExperience?: number;
      countriesCovered?: string[];
      heightCm?: number;
      weightKg?: number;
    }): Promise<AuthUser> => {
      const response = await api.auth.register(body);
      return handleAuthResponse(response);
    },
    [handleAuthResponse],
  );

  const logout = useCallback(async () => {
    try {
      if (token) {
        await api.auth.logout(token, refreshToken ?? undefined);
      }
    } catch {
      // Logout is best-effort; clear local state regardless
    } finally {
      setUser(null);
      setToken(null);
      setRefreshToken(null);
      await clearTokens();
    }
  }, [token, refreshToken, clearTokens]);

  const refreshMe = useCallback(async () => {
    if (!token) throw new Error('Not authenticated');
    const me = await api.auth.me(token);
    setUser({
      id: me.id,
      email: me.email,
      username: me.username,
      role: normalizeRole(me.role),
      name: me.name,
      twoFactorEnabled: me.twoFactorEnabled,
    });
  }, [token]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!token) throw new Error('Not authenticated');
      await api.auth.changePassword(token, currentPassword, newPassword);
    },
    [token],
  );

  const verifyTwoFactor = useCallback(
    async (twoFactorToken: string, code: string): Promise<AuthUser> => {
      const response = await api.auth.verifyTwoFactor(twoFactorToken, code);
      return handleAuthResponse(response);
    },
    [handleAuthResponse],
  );

  const requestPasswordReset = useCallback(async (email: string) => {
    await api.auth.forgotPassword(email);
  }, []);

  const resetPassword = useCallback(async (tokenValue: string, newPassword: string) => {
    await api.auth.resetPassword(tokenValue, newPassword);
  }, []);

  const oauthLogin = useCallback(
    async (body: {
      provider: string;
      providerUserId?: string;
      idToken?: string;
      accessToken?: string;
      email?: string;
      name?: string;
    }): Promise<AuthUser> => {
      const response = await api.auth.oauthLogin(body);
      return handleAuthResponse(response);
    },
    [handleAuthResponse],
  );

  const setTwoFactorEnabled = useCallback(
    async (enabled: boolean) => {
      if (!token) throw new Error('Not authenticated');
      await api.auth.setTwoFactorEnabled(token, enabled);
      setUser((currentUser) => (currentUser ? { ...currentUser, twoFactorEnabled: enabled } : currentUser));
    },
    [token],
  );

  const startTwoFactorSetup = useCallback(async (): Promise<TwoFactorSetupResponse> => {
    if (!token) throw new Error('Not authenticated');
    return api.auth.startTwoFactorSetup(token);
  }, [token]);

  const confirmTwoFactorSetup = useCallback(
    async (code: string) => {
      if (!token) throw new Error('Not authenticated');
      await api.auth.confirmTwoFactorSetup(token, code);
      setUser((currentUser) => (currentUser ? { ...currentUser, twoFactorEnabled: true } : currentUser));
    },
    [token],
  );

  const getTwoFactorStatus = useCallback(async () => {
    if (!token) throw new Error('Not authenticated');
    const me = await api.auth.me(token);
    setUser({
      id: me.id,
      email: me.email,
      username: me.username,
      role: normalizeRole(me.role),
      name: me.name,
      twoFactorEnabled: me.twoFactorEnabled,
    });
    return me.twoFactorEnabled;
  }, [token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      refreshToken,
      isLoading,
      isAuthenticated: !!user && !!token,
      login,
      register,
      logout,
      refreshMe,
      changePassword,
      verifyTwoFactor,
      requestPasswordReset,
      resetPassword,
      oauthLogin,
      setTwoFactorEnabled,
      startTwoFactorSetup,
      confirmTwoFactorSetup,
      getTwoFactorStatus,
    }),
    [
      user,
      token,
      refreshToken,
      isLoading,
      login,
      register,
      logout,
      refreshMe,
      changePassword,
      verifyTwoFactor,
      requestPasswordReset,
      resetPassword,
      oauthLogin,
      setTwoFactorEnabled,
      startTwoFactorSetup,
      confirmTwoFactorSetup,
      getTwoFactorStatus,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
