import type { ApiRequest } from './core';
import { resolveAvatarUrl } from '@/lib/mediaUrls';

type PlayerProfileResponse = {
  id: string;
  user_id: string;
  full_name: string;
  date_of_birth: string;
  position: string | null;
  secondary_positions: string[];
  height_cm: number | null;
  weight_kg: number | null;
  nationality: string | null;
  city: string | null;
  country: string | null;
  bio: string | null;
  profile_picture_url: string | null;
  cover_image_url: string | null;
  is_verified: boolean;
  basic_verified_at: string | null;
  club_verified_at: string | null;
  performance_verified_at: string | null;
  availability_status: 'available' | 'trialing' | 'contracted' | null;
  club_name: string | null;
  preferred_foot: 'left' | 'right' | 'both' | null;
  ai_score: number;
  skill_scores?: Record<string, number>;
  total_posts: number;
  total_likes: number;
  total_views: number;
  is_featured: boolean;
  featured_until: string | null;
  profile_completeness: number;
  stats?: {
    id: string;
    player_id: string;
    season_year: number;
    goals: number;
    assists: number;
    matches_played: number;
    yellow_cards: number;
    red_cards: number;
    clean_sheets: number;
    avg_rating: number | null;
    created_at: string;
    updated_at: string;
  }[];
  career_timeline?: {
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
  }[];
  achievements?: {
    id: string;
    player_id: string;
    title: string;
    description: string;
    year: number;
    competition_level: 'local' | 'regional' | 'national' | 'international';
    verified: boolean;
    evidence_url: string | null;
    created_at: string;
    updated_at: string;
  }[];
  created_at: string;
  updated_at: string;
};

type PlayersResponse = {
  data: PlayerProfileResponse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

function normalizePlayerProfile(player: PlayerProfileResponse): PlayerProfileResponse {
  return {
    ...player,
    profile_picture_url: resolveAvatarUrl(player.profile_picture_url),
    cover_image_url: resolveAvatarUrl(player.cover_image_url),
  };
}

type GlobalPlayerSearchResponse = {
  players: PlayerProfileResponse[];
  totalPlayers: number;
  page: number;
  limit: number;
};

type UpdatePlayerProfileBody = {
  fullName?: string;
  dateOfBirth?: string;
  nationality?: string;
  position?: string;
  secondaryPositions?: string[];
  preferredFoot?: 'left' | 'right' | 'both';
  heightCm?: number;
  weightKg?: number;
  city?: string;
  country?: string;
  clubName?: string;
  availabilityStatus?: 'available' | 'trialing' | 'contracted';
  bio?: string;
  profilePictureUrl?: string;
  coverImageUrl?: string;
};

type CareerTimelineBody = {
  title?: string;
  description?: string | null;
  startDate?: string;
  endDate?: string | null;
  isCurrent?: boolean;
  evidenceUrl?: string | null;
};

type AchievementBody = {
  title?: string;
  description?: string;
  year?: number;
  competitionLevel?: 'local' | 'regional' | 'national' | 'international';
  evidenceUrl?: string | null;
};

export function createPlayersApi(request: ApiRequest) {
  return {
    list(params?: {
      position?: string;
      country?: string;
      city?: string;
      availabilityStatus?: 'available' | 'trialing' | 'contracted';
      q?: string;
      page?: number;
      limit?: number;
    }) {
      const sp = new URLSearchParams();
      if (params?.q) {
        sp.set('q', params.q);
        sp.set('type', 'player');
      } else {
        if (params?.position) sp.set('position', params.position);
        if (params?.country) sp.set('country', params.country);
        if (params?.city) sp.set('city', params.city);
        if (params?.availabilityStatus) sp.set('availabilityStatus', params.availabilityStatus);
      }
      if (params?.page != null) sp.set('page', String(params.page));
      if (params?.limit != null) sp.set('limit', String(params.limit));
      const q = sp.toString();
      const path = params?.q ? `/search/global?${q}` : `/player${q ? `?${q}` : ''}`;

      return request<PlayersResponse | PlayerProfileResponse[] | GlobalPlayerSearchResponse>(path, {
        method: 'GET',
      }).then((payload) => {
        if ('players' in payload) {
          const page = params?.page ?? payload.page ?? 1;
          const limit = params?.limit ?? payload.limit ?? payload.players.length;
          const total = payload.totalPlayers ?? payload.players.length;
          return {
            data: payload.players.map(normalizePlayerProfile),
            total,
            page,
            limit,
            totalPages: Math.max(1, Math.ceil(total / Math.max(1, limit))),
          };
        }

        if (Array.isArray(payload)) {
          const page = params?.page ?? 1;
          const limit = params?.limit ?? payload.length;
          return {
            data: payload.map(normalizePlayerProfile),
            total: payload.length,
            page,
            limit,
            totalPages: 1,
          };
        }

        return {
          ...payload,
          data: payload.data.map(normalizePlayerProfile),
        };
      });
    },
    featured(params?: { limit?: number; token?: string }) {
      const sp = new URLSearchParams();
      if (params?.limit != null) sp.set('limit', String(params.limit));
      const q = sp.toString();

      return request<unknown[]>(`/player/featured${q ? `?${q}` : ''}`, {
        method: 'GET',
        token: params?.token,
      });
    },
    getById(id: string, token?: string) {
      return request<PlayerProfileResponse>(`/player/profile/${id}`, {
        method: 'GET',
        token,
      }).then(normalizePlayerProfile);
    },
    me(userId: string, token: string) {
      return request<PlayerProfileResponse>(`/player/profile/${userId}`, {
        method: 'GET',
        token,
      }).then(normalizePlayerProfile);
    },
    update(token: string, body: UpdatePlayerProfileBody) {
      return request<PlayerProfileResponse>('/player/profile', {
        method: 'PATCH',
        token,
        body: JSON.stringify(body),
      }).then(normalizePlayerProfile);
    },
    updateSkillScore(token: string, body: { skill: string; score: number; aiScored?: boolean }) {
      return request<Record<string, unknown>>('/player/profile/skills', {
        method: 'PATCH',
        token,
        body: JSON.stringify(body),
      });
    },
    timeline: {
      create(token: string, body: Required<Pick<CareerTimelineBody, 'title' | 'startDate'>> & CareerTimelineBody) {
        return request<PlayerProfileResponse>('/player/profile/timeline', {
          method: 'POST',
          token,
          body: JSON.stringify(body),
        }).then(normalizePlayerProfile);
      },
      update(token: string, timelineId: string, body: CareerTimelineBody) {
        return request<PlayerProfileResponse>(`/player/profile/timeline/${timelineId}`, {
          method: 'PATCH',
          token,
          body: JSON.stringify(body),
        }).then(normalizePlayerProfile);
      },
      remove(token: string, timelineId: string) {
        return request<PlayerProfileResponse>(`/player/profile/timeline/${timelineId}`, {
          method: 'DELETE',
          token,
        }).then(normalizePlayerProfile);
      },
    },
    achievements: {
      create(
        token: string,
        body: Required<Pick<AchievementBody, 'title' | 'description' | 'year' | 'competitionLevel'>> & AchievementBody,
      ) {
        return request<PlayerProfileResponse>('/player/profile/achievements', {
          method: 'POST',
          token,
          body: JSON.stringify(body),
        }).then(normalizePlayerProfile);
      },
      update(token: string, achievementId: string, body: AchievementBody) {
        return request<PlayerProfileResponse>(`/player/profile/achievements/${achievementId}`, {
          method: 'PATCH',
          token,
          body: JSON.stringify(body),
        }).then(normalizePlayerProfile);
      },
      remove(token: string, achievementId: string) {
        return request<PlayerProfileResponse>(`/player/profile/achievements/${achievementId}`, {
          method: 'DELETE',
          token,
        }).then(normalizePlayerProfile);
      },
    },
  };
}
