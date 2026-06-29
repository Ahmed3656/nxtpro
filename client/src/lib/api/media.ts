import type { ApiFormDataRequest } from './core';
import { Platform } from 'react-native';

export interface MediaUploadFile {
  uri: string;
  name: string;
  type: string;
  file?: Blob;
}

export interface MediaUploadResult {
  url: string;
  contentType?: 'image' | 'video' | 'audio';
  mimeType?: string;
  fileName?: string;
  size?: number;
  thumbnailUrl?: string | null;
  raw: unknown;
}

export interface MediaUploadOptions {
  resourceType?: 'image' | 'video' | 'audio';
  fieldName?: string;
}

function normalizeUploadUri(uri: string): string {
  if (!uri) return uri;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(uri)) {
    return uri;
  }
  if (uri.startsWith('/')) {
    return `file://${uri}`;
  }
  return uri;
}

function getPayloadObject(payload: any): any {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  if (payload.data && typeof payload.data === 'object') {
    return payload.data;
  }

  return payload;
}

function normalizeUploadedMedia(payload: any): MediaUploadResult | null {
  const data = getPayloadObject(payload);
  if (!data) {
    return null;
  }

  const direct = payload.url ?? payload.secure_url ?? payload.location ?? payload.fileUrl ?? payload.file_url;
  const nested = data.url ?? data.secure_url ?? data.location ?? data.fileUrl ?? data.file_url;
  const url = typeof direct === 'string' && direct.length > 0 ? direct : nested;

  if (typeof url !== 'string' || url.length === 0) {
    return null;
  }

  const contentType = data.contentType ?? data.content_type ?? data.resourceType ?? data.resource_type;
  const normalizedContentType =
    contentType === 'video' || contentType === 'image' || contentType === 'audio' ? contentType : undefined;
  const thumbnailUrl = data.thumbnailUrl ?? data.thumbnail_url ?? data.videoThumbnailUrl ?? data.video_thumbnail_url;
  const size = Number(data.size);

  return {
    url,
    contentType: normalizedContentType,
    mimeType: typeof data.mimeType === 'string' ? data.mimeType : typeof data.mime_type === 'string' ? data.mime_type : undefined,
    fileName: typeof data.fileName === 'string' ? data.fileName : typeof data.file_name === 'string' ? data.file_name : undefined,
    size: Number.isFinite(size) ? size : undefined,
    thumbnailUrl: typeof thumbnailUrl === 'string' ? thumbnailUrl : thumbnailUrl === null ? null : undefined,
    raw: payload,
  };
}

export function createMediaApi(requestFormData: ApiFormDataRequest) {
  const uploadPath = process.env.EXPO_PUBLIC_MEDIA_UPLOAD_PATH ?? '/upload';
  const uploadTimeoutMs = Number(process.env.EXPO_PUBLIC_MEDIA_UPLOAD_TIMEOUT_MS ?? '300000');

  const mediaApi = {
    async upload(
      token: string,
      file: MediaUploadFile,
      options?: MediaUploadOptions,
    ): Promise<MediaUploadResult> {
      const formData = new FormData();
      const fieldName = options?.fieldName ?? 'file';
      const normalizedUri = normalizeUploadUri(file.uri);
      const normalizedType =
        file.type ||
        (options?.resourceType === 'video' ? 'video/mp4' : options?.resourceType === 'audio' ? 'audio/mpeg' : 'image/jpeg');
      const webFile = file.file ?? (Platform.OS === 'web' ? await fetchWebBlob(normalizedUri, normalizedType) : null);

      if (webFile) {
        formData.append(fieldName, webFile, file.name);
      } else {
        formData.append(fieldName, {
          uri: normalizedUri,
          name: file.name,
          type: normalizedType,
        } as any);
      }

      if (options?.resourceType) {
        formData.append('resourceType', options.resourceType);
      }

      const raw = await requestFormData<unknown>(uploadPath, {
        method: 'POST',
        token,
        formData,
        timeoutMs: uploadTimeoutMs,
      });

      const uploaded = normalizeUploadedMedia(raw);
      if (!uploaded) {
        throw new Error('Upload succeeded but no media URL was returned by backend.');
      }

      return uploaded;
    },

    async uploadMultiple(
      token: string,
      files: MediaUploadFile[],
      options?: MediaUploadOptions | ((file: MediaUploadFile, index: number) => MediaUploadOptions | undefined),
    ): Promise<MediaUploadResult[]> {
      const uploads = files.map((file, index) => {
        const perFileOptions = typeof options === 'function' ? options(file, index) : options;
        return mediaApi.upload(token, file, perFileOptions);
      });

      return Promise.all(uploads);
    },
  };

  return mediaApi;
}

async function fetchWebBlob(uri: string, fallbackType: string): Promise<Blob | null> {
  if (!uri || !/^(blob:|data:|https?:\/\/)/i.test(uri)) {
    return null;
  }

  try {
    const response = await fetch(uri);
    const blob = await response.blob();
    return blob.type ? blob : blob.slice(0, blob.size, fallbackType);
  } catch {
    return null;
  }
}
