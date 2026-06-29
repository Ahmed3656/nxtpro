import { api } from '@/lib/api';

// Backward-compatible helper for older call sites.
export async function apiGet<T>(path: string): Promise<T> {
  return api.request<T>(path, { method: 'GET' });
}

export const API_BASE_URL = api.baseUrl;
