import type { ApiRequest } from './core';

export function createAuthApi(request: ApiRequest) {
  return {
    register(body: {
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
    }) {
      return request<import('@/types/auth').AuthResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
    login(body: { email: string; password: string }) {
      return request<import('@/types/auth').AuthResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
    refresh(refreshToken: string) {
      return request<import('@/types/auth').AuthResponse>('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    },
    me(token: string) {
      return request<{
        id: string;
        email: string;
        username?: string | null;
        role: string;
        name: string;
        status: string;
        twoFactorEnabled: boolean;
        lastActive?: string;
        createdAt: string;
      }>('/auth/me', {
        method: 'GET',
        token,
      });
    },
    exportData(token: string) {
      return request<import('@/types/auth').AccountExportData>('/auth/export', {
        method: 'GET',
        token,
      });
    },
    logout(token: string, refreshToken?: string) {
      return request<{ message: string }>('/auth/logout', {
        method: 'POST',
        token,
        body: JSON.stringify(refreshToken != null ? { refreshToken } : {}),
      });
    },
    changePassword(token: string, currentPassword: string, newPassword: string) {
      return request<{ message: string }>('/auth/password', {
        method: 'PATCH',
        token,
        body: JSON.stringify({ currentPassword, newPassword }),
      });
    },
    forgotPassword(email: string) {
      return request<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
    },
    resetPassword(tokenValue: string, newPassword: string) {
      return request<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: tokenValue, newPassword }),
      });
    },
    oauthLogin(body: {
      provider: string;
      providerUserId?: string;
      idToken?: string;
      accessToken?: string;
      email?: string;
      name?: string;
    }) {
      return request<import('@/types/auth').AuthResponse>('/auth/oauth', {
        method: 'POST',
        body: JSON.stringify(body),
      });
    },
    setTwoFactorEnabled(token: string, enabled: boolean) {
      return request<{ message: string }>('/auth/2fa', {
        method: 'PATCH',
        token,
        body: JSON.stringify({ enabled }),
      });
    },
    startTwoFactorSetup(token: string) {
      return request<import('@/types/auth').TwoFactorSetupResponse>('/auth/2fa/setup', {
        method: 'PATCH',
        token,
      });
    },
    confirmTwoFactorSetup(token: string, code: string) {
      return request<{ message: string }>('/auth/2fa/confirm', {
        method: 'PATCH',
        token,
        body: JSON.stringify({ code }),
      });
    },
    verifyTwoFactor(twoFactorToken: string, code: string) {
      return request<import('@/types/auth').AuthResponse>('/auth/2fa/verify', {
        method: 'POST',
        body: JSON.stringify({ twoFactorToken, code }),
      });
    },
  };
}
