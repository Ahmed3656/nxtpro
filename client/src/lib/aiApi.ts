/**
 * Client for NxtPro AI inference API (Integration Guide v1.5).
 * Uses multipart/form-data. Set EXPO_PUBLIC_AI_MODEL_API_KEY to the same value as the server's
 * AI_MODEL_API_KEY. Optional: EXPO_PUBLIC_AI_API_URL (defaults to https://api.nxtpro.ai).
 *
 * Note: Prefer routing these calls through your backend in production so the model key is not embedded in the app.
 */

import axios, { isAxiosError } from 'axios';

const AI_BASE =
  process.env.EXPO_PUBLIC_AI_API_URL?.replace(/\/$/, '') ?? 'https://api.nxtpro.ai';
const AI_KEY = process.env.EXPO_PUBLIC_AI_MODEL_API_KEY;
const AI_TIMEOUT_MS = Number(process.env.EXPO_PUBLIC_AI_API_TIMEOUT_MS ?? '120000');

const aiClient = axios.create({
  baseURL: AI_BASE,
  timeout: AI_TIMEOUT_MS,
});

function requireAiKey(): string {
  if (!AI_KEY?.trim()) {
    if (__DEV__) {
      console.warn(
        '[aiApi] Set EXPO_PUBLIC_AI_MODEL_API_KEY in client/.env to enable scoring (see Integration Guide v1.5).',
      );
    }
    throw new Error('Scoring is not available right now. Please try again later.');
  }
  return AI_KEY.trim();
}

/** React Native file shape for FormData (expo-image-picker / document picker). */
export type AiUploadFile = {
  uri: string;
  name: string;
  type: string;
};

function appendRnFile(fd: FormData, field: string, file: AiUploadFile) {
  fd.append(field, { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
}

function formWithVideo(video: AiUploadFile, extra?: Record<string, string | number>): FormData {
  const fd = new FormData();
  appendRnFile(fd, 'video', video);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      fd.append(k, String(v));
    }
  }
  return fd;
}

function formWithImage(image: AiUploadFile, extra?: Record<string, string | number>): FormData {
  const fd = new FormData();
  appendRnFile(fd, 'image', image);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      fd.append(k, String(v));
    }
  }
  return fd;
}

function extractServerMessage(data: unknown): string | undefined {
  if (data == null) return undefined;
  if (typeof data === 'string') {
    const t = data.trim();
    if (t.startsWith('<') || t.length > 800) return undefined;
    return data;
  }
  if (typeof data !== 'object') return undefined;
  const o = data as Record<string, unknown>;
  if (typeof o.message === 'string') return o.message;
  if (typeof o.error === 'string') return o.error;
  const d = o.detail;
  if (typeof d === 'string') return d;
  if (Array.isArray(d) && d.length > 0) {
    const first = d[0];
    if (typeof first === 'string') return first;
    if (first && typeof first === 'object' && 'msg' in first) {
      const m = (first as { msg: unknown }).msg;
      if (typeof m === 'string') return m;
    }
  }
  return undefined;
}

/** When the API returns 5xx with no detail or a generic phrase, show a helpful client message. */
function isVagueFivexxMessage(s: string): boolean {
  const t = s.trim().toLowerCase();
  return (
    t === 'internal server error' ||
    t === 'server error' ||
    t === 'bad gateway' ||
    t === 'gateway timeout' ||
    t === 'service unavailable' ||
    t === 'error'
  );
}

async function postMultipart<T>(path: string, body: FormData): Promise<T> {
  const key = requireAiKey();
  try {
    const { data } = await aiClient.post<T>(path, body, {
      headers: {
        Authorization: `Bearer ${key}`,
        'X-API-Key': key,
        // Do not set Content-Type - axios must add multipart boundary for FormData (RN/iOS).
      },
    });
    return data;
  } catch (error) {
    if (isAxiosError(error)) {
      if (!error.response) {
        const net =
          error.code === 'ECONNABORTED'
            ? 'Request timed out. Try a shorter clip or check your connection.'
            : error.message || 'Network error. Check your connection and try again.';
        if (__DEV__) {
          console.warn('[aiApi]', path, error.message, error.code);
        }
        throw new Error(net);
      }
      const raw = error.response.data;
      const status = error.response.status;
      const fromServer = extractServerMessage(raw);
      if (__DEV__) {
        console.warn('[aiApi]', path, status, raw ?? error.message);
      }
      const friendly401 = "We couldn't connect to scoring. Check EXPO_PUBLIC_AI_MODEL_API_KEY matches the server's AI_MODEL_API_KEY.";
      const friendly =
        status === 401
          ? friendly401
          : status === 422
            ? "We couldn't read this clip clearly. Film again with good light and full body in frame."
            : status === 503
              ? 'Scoring is temporarily busy. Try again in a few minutes.'
              : undefined;
      const fivexxFallback =
        'The scoring service had a problem processing this clip. Try again in a minute, or re-export the video as MP4 (H.264) if it still fails.';
      // Prefer API detail (e.g. invalid key) over generic copy for 401.
      let resolved = status === 401 ? (fromServer ?? friendly) : friendly ?? fromServer;
      if (status >= 500 && status < 600 && (!fromServer || isVagueFivexxMessage(fromServer))) {
        resolved = fivexxFallback;
      }
      let msg = resolved ?? 'Something went wrong. Please try again.';
      if (__DEV__ && status >= 500) {
        msg += `\n\n(Debug: ${AI_BASE}${path} - HTTP ${status})`;
      }
      throw new Error(msg);
    }
    throw error;
  }
}

export const aiApi = {
  baseUrl: AI_BASE,

  moderateVideo(video: AiUploadFile) {
    return postMultipart<unknown>('/moderate-video', formWithVideo(video));
  },

  analyzePace(video: AiUploadFile, userHeightCm: number) {
    return postMultipart<import('@/types/ai').PaceAnalyzeResponse>(
      '/api/pace/analyze',
      formWithVideo(video, { user_height_cm: userHeightCm }),
    );
  },

  analyzePassing(video: AiUploadFile) {
    return postMultipart<import('@/types/ai').PassingAnalyzeResponse>(
      '/api/passing/analyze',
      formWithVideo(video),
    );
  },

  /** Slalom drill - POST /api/dribbling/slalom */
  analyzeDribblingSlalom(video: AiUploadFile) {
    return postMultipart<import('@/types/ai').DribblingSlalomResponse>(
      '/api/dribbling/slalom',
      formWithVideo(video),
    );
  },

  /** Figure-8 drill - POST /api/dribbling/figure8 */
  analyzeDribblingFigure8(video: AiUploadFile) {
    return postMultipart<import('@/types/ai').DribblingFigure8Response>(
      '/api/dribbling/figure8',
      formWithVideo(video),
    );
  },

  physicalHighKnees(video: AiUploadFile) {
    return postMultipart<import('@/types/ai').PhysicalHighKneesResponse>(
      '/api/physical/high-knees',
      formWithVideo(video),
    );
  },

  physicalJump(video: AiUploadFile, userHeightCm: number) {
    return postMultipart<import('@/types/ai').PhysicalJumpResponse>(
      '/api/physical/jump',
      formWithVideo(video, { user_height_cm: userHeightCm }),
    );
  },

  /** Canonical for agility + hops (v1.5 - unified endpoint). */
  physicalAgility(video: AiUploadFile) {
    return postMultipart<import('@/types/ai').PhysicalAgilityResponse>(
      '/api/physical/agility',
      formWithVideo(video),
    );
  },

  physicalBurpees(video: AiUploadFile) {
    return postMultipart<import('@/types/ai').PhysicalBurpeesResponse>(
      '/api/physical/burpees',
      formWithVideo(video),
    );
  },

  physicalArchetype(image: AiUploadFile, heightCm: number) {
    return postMultipart<import('@/types/ai').PhysicalArchetypeResponse>(
      '/api/physical/archetype',
      formWithImage(image, { height_cm: heightCm }),
    );
  },
};
