import { UserRole } from '.';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterPlayerData {
  email: string;
  password: string;
  fullName: string;
  dateOfBirth: string;
  phone?: string;
  position: string;
  nationality: string;
  city: string;
  country: string;
}

export interface RegisterScoutData {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
  organization: string;
  organizationType: 'club' | 'agency' | 'independent';
  yearsExperience: number;
  countriesCovered: string[];
}

export interface AuthResponse {
  user: {
    id: string;
    email: string;
    username?: string | null;
    role: UserRole;
    name: string;
    twoFactorEnabled?: boolean;
  };
  token: string;
  /** Optional: use for POST /api/auth/refresh when token expires */
  refreshToken?: string;
  /** Optional: token expiry in seconds */
  expiresIn?: number;
  twoFactorRequired?: boolean;
  twoFactorToken?: string;
}

export interface TwoFactorSetupResponse {
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
}

export interface AccountExportData {
  exportedAt: string;
  schemaVersion: number;
  account: Record<string, unknown>;
  profiles: Record<string, unknown>;
  playerData: Record<string, unknown>;
  activity: Record<string, unknown>;
}

export interface LoginResult {
  twoFactorRequired: boolean;
  twoFactorToken?: string;
  user?: AuthResponse['user'];
}

export interface AuthError {
  message: string;
  field?: string;
}
