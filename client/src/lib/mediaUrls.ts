import { API_BASE } from './api/core';

const ABSOLUTE_URL_RE = /^[a-z][a-z\d+\-.]*:/i;

function getApiOrigin(): string | null {
  try {
    return new URL(API_BASE).origin;
  } catch {
    return null;
  }
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

export function resolveBackendMediaUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;

  const raw = value.trim();
  if (!raw) return null;

  if (ABSOLUTE_URL_RE.test(raw)) {
    if (/^(http|https):\/\//i.test(raw) || /^data:image\//i.test(raw)) {
      try {
        const mediaUrl = new URL(raw);
        const apiOrigin = getApiOrigin();
        if (apiOrigin && isLoopbackHost(mediaUrl.hostname) && mediaUrl.pathname.startsWith('/uploads/')) {
          return `${apiOrigin}${mediaUrl.pathname}${mediaUrl.search}${mediaUrl.hash}`;
        }
      } catch {
        return raw;
      }
      return raw;
    }
    return null;
  }

  const origin = getApiOrigin();
  if (!origin) return raw;

  const path = raw.startsWith('/') ? raw : `/${raw}`;
  return `${origin}${path}`;
}

export const resolveMediaUrl = resolveBackendMediaUrl;

export function resolveAvatarUrl(value: unknown): string | null {
  return resolveBackendMediaUrl(value);
}
