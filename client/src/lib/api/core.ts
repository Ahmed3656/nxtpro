import axios, { AxiosHeaders, isAxiosError } from 'axios';

export const API_BASE = process.env.EXPO_PUBLIC_API_URL;
const API_TIMEOUT_MS = Number(process.env.EXPO_PUBLIC_API_TIMEOUT_MS ?? '10000');

if (!API_BASE) {
  throw new Error('EXPO_PUBLIC_API_URL is not set. Configure it in client/.env');
}

const apiClient = axios.create({
  baseURL: API_BASE,
  timeout: API_TIMEOUT_MS,
});

export type ApiMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
export type ApiFormMethod = 'POST' | 'PATCH' | 'PUT';

export interface ApiRequestOptions {
  method?: ApiMethod;
  body?: string;
  headers?: Record<string, string>;
  token?: string;
}

export interface ApiFormDataRequestOptions {
  method?: ApiFormMethod;
  formData: FormData;
  headers?: Record<string, string>;
  token?: string;
  timeoutMs?: number;
}

export type ApiRequest = <T>(path: string, options?: ApiRequestOptions) => Promise<T>;
export type ApiFormDataRequest = <T>(path: string, options: ApiFormDataRequestOptions) => Promise<T>;

export const request: ApiRequest = async <T>(path: string, options: ApiRequestOptions = {}) => {
  const { token, method = 'GET', body, headers } = options;

  try {
    const requestHeaders = new AxiosHeaders(headers ?? {});
    if (token) {
      requestHeaders.set('Authorization', `Bearer ${token}`);
    }
    requestHeaders.set('Content-Type', 'application/json');

    const parsedBody =
      body == null || body === ''
        ? undefined
        : (() => {
            try {
              return JSON.parse(body);
            } catch {
              return body;
            }
          })();

    const response = await apiClient.request<unknown>({
      url: path,
      method,
      data: parsedBody,
      headers: requestHeaders,
    });

    const data = response.data;

    if (
      data &&
      typeof data === 'object' &&
      'data' in (data as Record<string, unknown>) &&
      (data as Record<string, unknown>).data !== undefined
    ) {
      return (data as { data: T }).data;
    }

    return data as T;
  } catch (error) {
    if (isAxiosError(error)) {
      if (error.code === 'ECONNABORTED') {
        throw new Error('Request timed out. Please check your connection and API server.');
      }
      const payload = error.response?.data as { message?: string; error?: string } | undefined;
      throw new Error(payload?.message ?? payload?.error ?? error.message);
    }

    throw error;
  }
};

export const requestFormData: ApiFormDataRequest = async <T>(path: string, options: ApiFormDataRequestOptions) => {
  const { token, method = 'POST', formData, headers, timeoutMs } = options;

  try {
    const requestHeaders = new AxiosHeaders(headers ?? {});
    if (token) {
      requestHeaders.set('Authorization', `Bearer ${token}`);
    }

    const response = await apiClient.request<unknown>({
      url: path,
      method,
      data: formData,
      headers: requestHeaders,
      timeout: timeoutMs ?? API_TIMEOUT_MS,
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
    });

    const data = response.data;

    if (
      data &&
      typeof data === 'object' &&
      'data' in (data as Record<string, unknown>) &&
      (data as Record<string, unknown>).data !== undefined
    ) {
      return (data as { data: T }).data;
    }

    return data as T;
  } catch (error) {
    if (isAxiosError(error)) {
      if (error.code === 'ECONNABORTED') {
        throw new Error('Upload timed out. Please check your connection and retry.');
      }
      const payload = error.response?.data as { message?: string; error?: string } | undefined;
      throw new Error(payload?.message ?? payload?.error ?? error.message);
    }

    throw error;
  }
};
