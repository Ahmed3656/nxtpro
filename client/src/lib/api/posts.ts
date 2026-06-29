import type { ApiRequest } from './core';
import type {
  PaginatedPosts,
  PostAttachmentResponse,
  PostAuthorResponse,
  PostMusicResponse,
  PostResponse,
} from '@/types/post';
import { resolveBackendMediaUrl } from '@/lib/mediaUrls';

type PostListParams = { page?: number; limit?: number; mine?: boolean; userId?: string };
type PageParams = { page?: number; limit?: number };

function toQuery(params?: PostListParams): string {
  const sp = new URLSearchParams();
  if (params?.page != null) sp.set('page', String(params.page));
  if (params?.limit != null) sp.set('limit', String(params.limit));
  if (params?.mine != null) sp.set('mine', String(params.mine));
  if (params?.userId) sp.set('userId', params.userId);
  const q = sp.toString();
  return q ? `?${q}` : '';
}

function normalizePostAuthor(author: PostAuthorResponse | null | undefined): PostAuthorResponse | null | undefined {
  if (!author) return author;

  const avatar =
    resolveBackendMediaUrl(author.profilePictureUrl) ??
    resolveBackendMediaUrl(author.profile_picture_url) ??
    resolveBackendMediaUrl(author.avatarUrl) ??
    resolveBackendMediaUrl(author.avatar_url);

  return {
    ...author,
    profilePictureUrl: avatar,
    profile_picture_url: avatar,
    avatarUrl: avatar,
    avatar_url: avatar,
  };
}

function normalizeAttachment(attachment: PostAttachmentResponse): PostAttachmentResponse {
  return {
    ...attachment,
    url: resolveBackendMediaUrl(attachment.url) ?? attachment.url,
    videoThumbnailUrl: resolveBackendMediaUrl(attachment.videoThumbnailUrl) ?? attachment.videoThumbnailUrl,
  };
}

function normalizeMusic(music: PostMusicResponse | null | undefined): PostMusicResponse | null {
  if (!music?.url) return null;

  return {
    ...music,
    url: resolveBackendMediaUrl(music.url) ?? music.url,
  };
}

function normalizePost(post: PostResponse): PostResponse {
  return {
    ...post,
    author: normalizePostAuthor(post.author),
    music: normalizeMusic(post.music),
    attachments: post.attachments?.map(normalizeAttachment),
  };
}

function normalizePage(page: PaginatedPosts): PaginatedPosts {
  return {
    ...page,
    data: (page.data ?? []).map(normalizePost),
  };
}

export function createPostsApi(request: ApiRequest) {
  return {
    async list(token?: string, params?: PostListParams) {
      const page = await request<PaginatedPosts>(`/post${toQuery(params)}`, {
        method: 'GET',
        token,
      });
      return normalizePage(page);
    },
    async feed(token?: string, params?: PageParams) {
      const page = await request<PaginatedPosts>(`/post${toQuery({ ...params, mine: false })}`, {
        method: 'GET',
        token,
      });
      return normalizePage(page);
    },
    async get(token: string | undefined, postId: string) {
      const post = await request<PostResponse>(`/post/${postId}`, {
        method: 'GET',
        token,
      });
      return normalizePost(post);
    },
    async highlights(token?: string, params?: PageParams) {
      const page = await request<PaginatedPosts>(`/post/highlights${toQuery(params)}`, {
        method: 'GET',
        token,
      });
      return normalizePage(page);
    },
    async trending(token?: string, params?: PageParams) {
      const page = await request<PaginatedPosts>(`/post/trending${toQuery(params)}`, {
        method: 'GET',
        token,
      });
      return normalizePage(page);
    },
    async fyp(token?: string, params?: PageParams) {
      const page = await request<PaginatedPosts>(`/post/fyp${toQuery(params)}`, {
        method: 'GET',
        token,
      });
      return normalizePage(page);
    },
    async bookmarks(token: string, params?: PageParams) {
      const page = await request<PaginatedPosts>(`/post/bookmarks${toQuery(params)}`, {
        method: 'GET',
        token,
      });
      return normalizePage(page);
    },
    async create(token: string, body: import('@/types/post').CreatePostDto) {
      const post = await request<PostResponse>('/post', {
        method: 'POST',
        token,
        body: JSON.stringify(body),
      });
      return normalizePost(post);
    },
    async update(token: string, postId: string, body: import('@/types/post').UpdatePostDto) {
      const post = await request<PostResponse>(`/post/${postId}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify(body),
      });
      return normalizePost(post);
    },
    like(token: string, postId: string) {
      return request<import('@/types/post').LikeResponse>(`/post/${postId}/like`, {
        method: 'POST',
        token,
      });
    },
    unlike(token: string, postId: string) {
      return request<import('@/types/post').LikeResponse>(`/post/${postId}/like`, {
        method: 'DELETE',
        token,
      });
    },
    listComments(token: string | undefined, postId: string, params?: PageParams) {
      return request<import('@/types/post').PaginatedComments>(`/post/${postId}/comments${toQuery(params)}`, {
        method: 'GET',
        token,
      });
    },
    createComment(token: string, postId: string, body: import('@/types/post').CreateCommentDto) {
      return request<import('@/types/post').CommentResponse>(`/post/${postId}/comment`, {
        method: 'POST',
        token,
        body: JSON.stringify(body),
      });
    },
    deleteComment(token: string, commentId: string) {
      return request<{ message?: string }>(`/comment/${commentId}`, {
        method: 'DELETE',
        token,
      });
    },
    bookmark(token: string, postId: string) {
      return request<import('@/types/post').BookmarkResponse>(`/post/${postId}/bookmark`, {
        method: 'POST',
        token,
      });
    },
    unbookmark(token: string, postId: string) {
      return request<import('@/types/post').BookmarkResponse>(`/post/${postId}/bookmark`, {
        method: 'DELETE',
        token,
      });
    },
    share(token: string, postId: string) {
      return request<import('@/types/post').ShareResponse>(`/post/${postId}/share`, {
        method: 'POST',
        token,
      });
    },
    report(token: string, body: import('@/types/post').ReportPostDto) {
      return request<{ message: string }>('/post/report', {
        method: 'POST',
        token,
        body: JSON.stringify(body),
      });
    },
  };
}
