import type { ApiRequest } from './core';

export function createVideosApi(request: ApiRequest) {
  return {
    create(
      token: string,
      body: { url: string; videoDuration?: number; videoThumbnailUrl?: string; caption?: string; visibility?: string },
    ) {
      return request<import('@/types/attachment').Video>('/post/ai-video', {
        method: 'POST',
        token,
        body: JSON.stringify(body),
      });
    },
    list(token: string, params?: { page?: number; limit?: number; mine?: boolean }) {
      const sp = new URLSearchParams();
      if (params?.page != null) sp.set('page', String(params.page));
      if (params?.limit != null) sp.set('limit', String(params.limit));
      if (params?.mine === false) sp.set('mine', 'false');
      const q = sp.toString();
      return request<{
        data: import('@/types/attachment').Video[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
      }>(`/post/videos${q ? `?${q}` : ''}`, { method: 'GET', token });
    },
    getOne(token: string, id: string) {
      return request<import('@/types/attachment').Video>(`/post/videos/${id}`, { method: 'GET', token });
    },
    update(
      token: string,
      id: string,
      body: { url?: string; videoDuration?: number; videoThumbnailUrl?: string; caption?: string; visibility?: string },
    ) {
      return request<import('@/types/attachment').Video>(`/post/videos/${id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify(body),
      });
    },
    delete(token: string, id: string) {
      return request<{ message: string }>(`/post/videos/${id}`, { method: 'DELETE', token });
    },
  };
}
