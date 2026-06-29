import { useAuth } from '@/contexts/AuthContext';

export function useAdminToken(): string {
  const { token } = useAuth();

  if (!token) {
    throw new Error('Not authenticated');
  }

  return token;
}
