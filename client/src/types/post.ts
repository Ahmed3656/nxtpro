export type PostVisibility = 'public' | 'connections' | 'private';

export interface PostAttachmentResponse {
  id: string;
  postId: string;
  contentType: 'image' | 'video';
  url: string;
  position: number;
  videoDuration?: number;
  videoThumbnailUrl?: string | null;
}

export interface PostAuthorResponse {
  id: string;
  role: 'player' | 'scout' | 'admin';
  name: string;
  profilePictureUrl: string | null;
  profile_picture_url?: string | null;
  avatarUrl?: string | null;
  avatar_url?: string | null;
  position?: string | null;
  isVerified?: boolean;
}

export interface PostMusicResponse {
  url: string;
  title: string | null;
  artist: string | null;
  durationMs: number | null;
}

export interface PostResponse {
  id: string;
  userId: string;
  author?: PostAuthorResponse | null;
  caption: string | null;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  sharesCount: number;
  isLiked: boolean;
  isBookmarked: boolean;
  visibility: PostVisibility;
  isHighlight: boolean;
  music: PostMusicResponse | null;
  attachments?: PostAttachmentResponse[];
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedPosts {
  data: PostResponse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreatePostDto {
  caption?: string;
  mediaUrls?: string[];
  visibility?: PostVisibility;
  musicUrl?: string | null;
  musicTitle?: string | null;
  musicArtist?: string | null;
  musicDurationMs?: number | null;
}

export interface UpdatePostDto {
  caption?: string | null;
  visibility?: PostVisibility;
  musicUrl?: string | null;
  musicTitle?: string | null;
  musicArtist?: string | null;
  musicDurationMs?: number | null;
}

export interface CommentResponse {
  id: string;
  postId: string;
  userId: string;
  userName?: string;
  userAvatarUrl?: string | null;
  content: string;
  parentCommentId?: string;
  isReported: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedComments {
  data: CommentResponse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateCommentDto {
  content: string;
  parentCommentId?: string;
}

export interface LikeResponse {
  liked: boolean;
  likesCount: number;
}

export interface BookmarkResponse {
  bookmarked: boolean;
}

export interface ShareResponse {
  sharesCount: number;
}

export interface ReportPostDto {
  postId: string;
  title: string;
  description?: string;
}
