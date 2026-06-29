import type { ApiRequest } from './core';

export function createProfileMediaApi(request: ApiRequest) {
  return {
    uploadAvatar(token: string, url: string) {
      return request<{ url: string }>('/profile/upload-avatar', {
        method: 'POST',
        token,
        body: JSON.stringify({ url }),
      });
    },
    uploadCover(token: string, url: string) {
      return request<{ url: string }>('/profile/upload-cover', {
        method: 'POST',
        token,
        body: JSON.stringify({ url }),
      });
    },
  };
}
