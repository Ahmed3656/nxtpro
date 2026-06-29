import type { ApiRequest } from './core';
import { resolveAvatarUrl } from '@/lib/mediaUrls';

type ScoutProfileResponse = {
  id: string;
  user_id: string;
  full_name: string;
  organization: string;
  organization_type: 'club' | 'agency' | 'independent';
  license_number: string | null;
  years_experience: number | null;
  scouting_positions: string[];
  countries_covered: string[];
  bio: string | null;
  profile_picture_url: string | null;
  cover_image_url: string | null;
  total_notes: number;
  verification_status: 'pending' | 'verified' | 'rejected';
  profile_completeness: number;
  created_at: string;
  updated_at: string;
};

type ScoutsResponse = {
  data: ScoutProfileResponse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

function normalizeScoutProfile(scout: ScoutProfileResponse): ScoutProfileResponse {
  return {
    ...scout,
    profile_picture_url: resolveAvatarUrl(scout.profile_picture_url),
    cover_image_url: resolveAvatarUrl(scout.cover_image_url),
  };
}

type GlobalScoutSearchResponse = {
  scouts: ScoutProfileResponse[];
  totalScouts: number;
  page: number;
  limit: number;
};

type UpdateScoutProfileBody = {
  fullName?: string;
  organization?: string;
  organizationType?: 'club' | 'agency' | 'independent';
  licenseNumber?: string;
  yearsExperience?: number;
  scoutingPositions?: string[];
  countriesCovered?: string[];
  bio?: string;
  profilePictureUrl?: string;
  coverImageUrl?: string;
};

export type ScoutNoteResponse = {
  id: string;
  scoutId: string;
  playerId: string;
  title: string;
  content: string;
  isPrivate: boolean;
  createdAt: string;
  updatedAt: string;
};

type ScoutNotesResponse = {
  data: ScoutNoteResponse[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export function createScoutsApi(request: ApiRequest) {
  return {
    list(params?: {
      organizationType?: 'club' | 'agency' | 'independent';
      country?: string;
      q?: string;
      page?: number;
      limit?: number;
    }) {
      const sp = new URLSearchParams();
      if (params?.q) {
        sp.set('q', params.q);
        sp.set('type', 'scout');
      } else {
        if (params?.organizationType) sp.set('organizationType', params.organizationType);
        if (params?.country) sp.set('country', params.country);
      }
      if (params?.page != null) sp.set('page', String(params.page));
      if (params?.limit != null) sp.set('limit', String(params.limit));
      const q = sp.toString();
      const path = params?.q ? `/search/global?${q}` : `/scout${q ? `?${q}` : ''}`;

      return request<ScoutsResponse | ScoutProfileResponse[] | GlobalScoutSearchResponse>(path, {
        method: 'GET',
      }).then((payload) => {
        if ('scouts' in payload) {
          const page = params?.page ?? payload.page ?? 1;
          const limit = params?.limit ?? payload.limit ?? payload.scouts.length;
          const total = payload.totalScouts ?? payload.scouts.length;
          return {
            data: payload.scouts.map(normalizeScoutProfile),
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
            data: payload.map(normalizeScoutProfile),
            total: payload.length,
            page,
            limit,
            totalPages: 1,
          };
        }

        return {
          ...payload,
          data: payload.data.map(normalizeScoutProfile),
        };
      });
    },
    getById(id: string, token?: string) {
      return request<ScoutProfileResponse>(`/scout/profile/${id}`, {
        method: 'GET',
        token,
      }).then(normalizeScoutProfile);
    },
    me(userId: string, token: string) {
      return request<ScoutProfileResponse>(`/scout/profile/${userId}`, {
        method: 'GET',
        token,
      }).then(normalizeScoutProfile);
    },
    update(token: string, body: UpdateScoutProfileBody) {
      return request<ScoutProfileResponse>('/scout/profile', {
        method: 'PATCH',
        token,
        body: JSON.stringify(body),
      }).then(normalizeScoutProfile);
    },
    notes: {
      list(token: string, params?: { playerId?: string; page?: number; limit?: number }) {
        const sp = new URLSearchParams();
        if (params?.playerId) sp.set('playerId', params.playerId);
        if (params?.page != null) sp.set('page', String(params.page));
        if (params?.limit != null) sp.set('limit', String(params.limit));
        const q = sp.toString();

        return request<ScoutNotesResponse>(`/scout/notes${q ? `?${q}` : ''}`, {
          method: 'GET',
          token,
        });
      },
      create(token: string, body: { playerId: string; title: string; content: string; isPrivate?: boolean }) {
        return request<ScoutNoteResponse>('/scout/notes', {
          method: 'POST',
          token,
          body: JSON.stringify(body),
        });
      },
      getById(token: string, noteId: string) {
        return request<ScoutNoteResponse>(`/scout/notes/${noteId}`, {
          method: 'GET',
          token,
        });
      },
      update(token: string, noteId: string, body: { title?: string; content?: string; isPrivate?: boolean }) {
        return request<ScoutNoteResponse>(`/scout/notes/${noteId}`, {
          method: 'PATCH',
          token,
          body: JSON.stringify(body),
        });
      },
      remove(token: string, noteId: string) {
        return request<{ message: string }>(`/scout/notes/${noteId}`, {
          method: 'DELETE',
          token,
        });
      },
    },
  };
}
