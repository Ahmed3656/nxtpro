import type { Achievement } from './achievement';

export type AvailabilityStatus = 'available' | 'trialing' | 'contracted';
export type PreferredFoot = 'left' | 'right' | 'both';

export interface PlayerProfile {
  id: string;
  user_id: string;
  full_name: string;
  date_of_birth: string;
  position: string;
  secondary_positions: string[];
  height_cm: number;
  weight_kg: number;
  nationality: string;
  city: string;
  country: string;
  bio: string;
  profile_picture_url: string | null;
  cover_image_url: string | null;
  is_verified: boolean;
  basic_verified_at: string | null;
  club_verified_at: string | null;
  performance_verified_at: string | null;
  availability_status: AvailabilityStatus;
  club_name: string | null;
  preferred_foot: PreferredFoot;
  ai_score: number;
  skill_scores?: Record<string, number>;
  total_posts: number;
  total_likes: number;
  total_views: number;
  is_featured: boolean;
  featured_until: string | null;
  profile_completeness: number;
  stats?: PlayerStats[];
  career_timeline?: CareerTimelineItem[];
  achievements?: Achievement[];
  created_at: string;
  updated_at: string;
}

export interface PlayerStats {
  id: string;
  player_id: string;
  matches_played: number;
  goals: number;
  assists: number;
  yellow_cards: number;
  red_cards: number;
  clean_sheets: number;
  avg_rating: number | null;
  season_year: number;
  created_at: string;
  updated_at: string;
}

export interface CareerTimelineItem {
  id: string;
  player_id: string;
  title: string;
  description: string | null;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  evidence_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlayerWithStats extends PlayerProfile {
  stats: PlayerStats;
}

export interface PlayerFilters {
  positions: string[];
  minAge: number;
  maxAge: number;
  minRating: number;
  verified: boolean | null;
  availabilityStatus: AvailabilityStatus | null;
}

export type PlayerSortOption =
  | 'ai_score_desc'
  | 'ai_score_asc'
  | 'avg_rating_desc'
  | 'avg_rating_asc'
  | 'matches_desc'
  | 'goals_desc'
  | 'name_asc'
  | 'name_desc';

export interface PlayerSortOptionItem {
  label: string;
  value: PlayerSortOption;
}

export interface Skill {
  name: string;
  level: number | null;
  /** When false or omitted, the player can submit videos for AI scoring. */
  ai_scored?: boolean;
}
