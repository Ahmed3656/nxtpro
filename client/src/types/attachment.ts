export interface Video {
  id: string;
  post_id: string;
  url: string;
  video_thumbnail_url: string | null;
  video_duration: number;
  title: string;
  views_count: number;
}

export interface Post {
  id: string;
  user_id: string;
  caption: string;
  mediaUrls?: string[];
  visibility: 'public' | 'private';
  likes_count: number;
  comments_count: number;
  shares_count: number;
  views_count: number;
  is_liked?: boolean;
  created_at: string;
  updated_at: string;
}
