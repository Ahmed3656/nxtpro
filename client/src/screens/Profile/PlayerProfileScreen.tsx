import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  Achievement,
  AvailabilityStatus,
  CareerTimelineItem,
  PlayerProfile,
  PlayerStats,
  PreferredFoot,
  Skill,
  Video,
} from '@/types';

import { useRouter } from 'expo-router';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as SecureStore from 'expo-secure-store';

import { useThemeColor } from '@/hooks/useThemeColor';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { ErrorState } from '@/components';
import { api } from '@/lib/api';
import type { ScoutNoteResponse } from '@/lib/api/scouts';
import type { PickedFile } from '@/lib/skillAiSubmission';

import {
  ActionButtons,
  CareerTimeline,
  OverviewTab,
  PostsTab,
  ProfileCompletion,
  ProfileHeader,
  ProfileTabs,
  QuickStatsCard,
  StatsTab,
} from './components';
import { PlayerProfileSkeleton } from './components/ProfileSkeletons';
import type { SkillScoreSubmission } from './components/SkillScoreSheet';

interface PlayerProfileScreenProps {
  playerId?: string;
}

export type TabType = 'overview' | 'posts' | 'stats';
export type StatsStyle = 'progress' | 'fifa';
type SkillScoringStatus = 'uploading' | 'queued' | 'scoring' | 'saving';
type ProfileEditorDraft = {
  fullName: string;
  dateOfBirth: string;
  position: string;
  secondaryPositions: string;
  preferredFoot: PreferredFoot;
  heightCm: string;
  weightKg: string;
  nationality: string;
  city: string;
  country: string;
  clubName: string;
  availabilityStatus: AvailabilityStatus;
  bio: string;
};
type TimelineEditorDraft = {
  id?: string;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  evidenceUrl: string;
};
type AchievementEditorDraft = {
  id?: string;
  title: string;
  description: string;
  year: string;
  competitionLevel: Achievement['competition_level'];
  evidenceUrl: string;
};

interface ProfilePost {
  id: string;
  caption: string;
  createdAt: string;
  mediaUrls: string[];
}

const VIDEO_EXTENSIONS = ['.mp4', '.mov', '.m4v', '.avi', '.mkv', '.webm'];
const PROFILE_PAGE_SIZE = 18;
const SKILL_CACHE_PREFIX = 'profile_skill_scores_v1';
const DEFAULT_PROFILE_IMAGE_MIME = 'image/jpeg';
const PROFILE_AVATAR_UPLOAD_WIDTH = 512;
const PROFILE_COVER_UPLOAD_WIDTH = 1600;

function normalizeNationality(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (raw.toLowerCase() === 'egypt') return 'Egyptian';
  return raw;
}

function normalizeDateOnly(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return raw;
  }
  return parsed.toISOString().slice(0, 10);
}

function hasExtension(url: string, extensions: string[]) {
  const normalized = url.toLowerCase();
  return extensions.some((ext) => normalized.includes(ext));
}

function normalizeMediaUrls(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => String(item ?? '').trim()).filter((item) => item.length > 0);
}

function splitCsv(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizePostMediaUrls(value: any): string[] {
  const attachmentUrls = Array.isArray(value?.attachments)
    ? value.attachments
        .slice()
        .sort((a: any, b: any) => Number(a?.position ?? 0) - Number(b?.position ?? 0))
        .map((attachment: any) => String(attachment?.url ?? '').trim())
        .filter((url: string) => url.length > 0)
    : [];

  return attachmentUrls.length > 0 ? attachmentUrls : normalizeMediaUrls(value?.mediaUrls ?? value?.media_urls);
}

function extensionFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('gif')) return 'gif';
  if (lower.includes('heic')) return 'heic';
  if (lower.includes('heif')) return 'heif';
  return 'jpg';
}

function extensionFromPath(path: string): string {
  const clean = path.split('?')[0] ?? path;
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : '';
}

function inferUploadType(file: PickedFile, fallbackKey: string): string {
  if (file.mimeType?.trim()) return file.mimeType;
  const ext = extensionFromPath(file.fileName ?? '') || extensionFromPath(file.uri);
  if (['jpg', 'jpeg'].includes(ext)) return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'mov') return 'video/quicktime';
  if (ext === 'm4v') return 'video/x-m4v';
  if (ext === 'webm') return 'video/webm';
  return fallbackKey === 'archetype' ? 'image/jpeg' : 'video/mp4';
}

function buildSkillUploadFile(file: PickedFile, key: string) {
  const type = inferUploadType(file, key);
  const resourceType: 'image' | 'video' = type.startsWith('image/') ? 'image' : 'video';
  const ext = extensionFromPath(file.fileName ?? '') || (resourceType === 'image' ? 'jpg' : 'mp4');
  return {
    upload: {
      uri: file.uri,
      name: file.fileName?.trim() || `${key}.${ext}`,
      type,
    },
    resourceType,
  };
}

function normalizeJobSkillKey(job: Record<string, unknown>): string {
  return String(job.skillKey ?? job.skill_key ?? '').trim().toLowerCase();
}

function normalizeNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizePlayerStats(value: unknown, fallbackPlayerId: string, fallbackDates: { createdAt: string; updatedAt: string }): PlayerStats {
  const row = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

  return {
    id: String(row.id ?? `${fallbackPlayerId}-stats`),
    player_id: String(row.player_id ?? row.playerId ?? fallbackPlayerId),
    matches_played: normalizeNumber(row.matches_played ?? row.matchesPlayed),
    goals: normalizeNumber(row.goals),
    assists: normalizeNumber(row.assists),
    yellow_cards: normalizeNumber(row.yellow_cards ?? row.yellowCards),
    red_cards: normalizeNumber(row.red_cards ?? row.redCards),
    clean_sheets: normalizeNumber(row.clean_sheets ?? row.cleanSheets),
    avg_rating:
      row.avg_rating == null && row.avgRating == null ? null : normalizeNumber(row.avg_rating ?? row.avgRating),
    season_year: normalizeNumber(row.season_year ?? row.seasonYear, new Date().getFullYear()),
    created_at: String(row.created_at ?? row.createdAt ?? fallbackDates.createdAt),
    updated_at: String(row.updated_at ?? row.updatedAt ?? fallbackDates.updatedAt),
  };
}

function normalizeCareerTimeline(value: unknown, fallbackPlayerId: string): CareerTimelineItem[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      const id = String(row.id ?? '');
      const title = String(row.title ?? '').trim();
      const startDate = normalizeDateOnly(row.start_date ?? row.startDate);

      if (!id || !title || !startDate) {
        return null;
      }

      return {
        id,
        player_id: String(row.player_id ?? row.playerId ?? fallbackPlayerId),
        title,
        description: row.description == null ? null : String(row.description),
        start_date: startDate,
        end_date: row.end_date == null && row.endDate == null ? null : normalizeDateOnly(row.end_date ?? row.endDate),
        is_current: Boolean(row.is_current ?? row.isCurrent ?? false),
        evidence_url: row.evidence_url == null && row.evidenceUrl == null ? null : String(row.evidence_url ?? row.evidenceUrl),
        created_at: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
        updated_at: String(row.updated_at ?? row.updatedAt ?? new Date().toISOString()),
      };
    })
    .filter((item): item is CareerTimelineItem => item != null);
}

function normalizeAchievements(value: unknown, fallbackPlayerId: string): Achievement[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      const id = String(row.id ?? '');
      const title = String(row.title ?? '').trim();
      const level = String(row.competition_level ?? row.competitionLevel ?? 'local');

      if (!id || !title) {
        return null;
      }

      return {
        id,
        player_id: String(row.player_id ?? row.playerId ?? fallbackPlayerId),
        title,
        description: String(row.description ?? ''),
        year: normalizeNumber(row.year, new Date().getFullYear()),
        competition_level: ['local', 'regional', 'national', 'international'].includes(level)
          ? (level as Achievement['competition_level'])
          : 'local',
        evidence_url: row.evidence_url == null && row.evidenceUrl == null ? null : String(row.evidence_url ?? row.evidenceUrl),
        verified: Boolean(row.verified ?? false),
      };
    })
    .filter((item): item is Achievement => item != null);
}

function normalizePlayerProfile(value: any): PlayerProfile {
  const id = String(value?.id ?? value?.user_id ?? value?.userId ?? '');
  const createdAt = String(value?.created_at ?? value?.createdAt ?? new Date().toISOString());
  const updatedAt = String(value?.updated_at ?? value?.updatedAt ?? new Date().toISOString());

  return {
    id,
    user_id: String(value?.user_id ?? value?.userId ?? ''),
    full_name: String(value?.full_name ?? value?.fullName ?? 'Unknown Player'),
    date_of_birth: normalizeDateOnly(value?.date_of_birth ?? value?.dateOfBirth),
    position: String(value?.position ?? ''),
    secondary_positions: Array.isArray(value?.secondary_positions)
      ? value.secondary_positions.map((item: unknown) => String(item).replace(/[{}]/g, '').trim())
      : [],
    height_cm: Number(value?.height_cm ?? value?.heightCm ?? 0),
    weight_kg: Number(value?.weight_kg ?? value?.weightKg ?? 0),
    nationality: normalizeNationality(value?.nationality),
    city: String(value?.city ?? ''),
    country: String(value?.country ?? ''),
    bio: String(value?.bio ?? ''),
    profile_picture_url: value?.profile_picture_url ?? value?.profilePictureUrl ?? null,
    cover_image_url: value?.cover_image_url ?? value?.coverImageUrl ?? null,
    is_verified: Boolean(value?.is_verified ?? value?.isVerified ?? false),
    basic_verified_at: value?.basic_verified_at ?? value?.basicVerifiedAt ?? null,
    club_verified_at: value?.club_verified_at ?? value?.clubVerifiedAt ?? null,
    performance_verified_at: value?.performance_verified_at ?? value?.performanceVerifiedAt ?? null,
    availability_status: value?.availability_status ?? value?.availabilityStatus ?? 'available',
    club_name: value?.club_name ?? value?.clubName ?? null,
    preferred_foot: value?.preferred_foot ?? value?.preferredFoot ?? 'right',
    ai_score: Number(value?.ai_score ?? value?.aiScore ?? 0),
    skill_scores: value?.skill_scores ?? value?.skillScores,
    total_posts: Number(value?.total_posts ?? value?.totalPosts ?? 0),
    total_likes: Number(value?.total_likes ?? value?.totalLikes ?? 0),
    total_views: Number(value?.total_views ?? value?.totalViews ?? 0),
    is_featured: Boolean(value?.is_featured ?? value?.isFeatured ?? false),
    featured_until: value?.featured_until ?? value?.featuredUntil ?? null,
    profile_completeness: Number(value?.profile_completeness ?? value?.profileCompleteness ?? 0),
    stats: Array.isArray(value?.stats)
      ? value.stats.map((item: unknown) => normalizePlayerStats(item, id, { createdAt, updatedAt }))
      : [],
    career_timeline: normalizeCareerTimeline(value?.career_timeline ?? value?.careerTimeline, id),
    achievements: normalizeAchievements(value?.achievements, id),
    created_at: createdAt,
    updated_at: updatedAt,
  };
}

function clampSkillLevel(value: unknown, fallback: number | null): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(99, Math.round(n))) : fallback;
}

function normalizeSkillName(name: string): string {
  return name.trim().toLowerCase();
}

function skillAliases(name: string): string[] {
  const normalized = normalizeSkillName(name);
  if (normalized === 'pace') return ['pace', 'speed'];
  if (normalized === 'finishing') return ['finishing', 'shooting'];
  if (normalized === 'defense') return ['defense', 'defending'];
  return [normalized];
}

function defaultSkills(position: string): Skill[] {
  if (position.toLowerCase() === 'goalkeeper') {
    return [
      { name: 'Diving', level: null, ai_scored: false },
      { name: 'Handling', level: null, ai_scored: false },
      { name: 'Kicking', level: null, ai_scored: false },
      { name: 'Positioning', level: null, ai_scored: false },
      { name: 'Reflexes', level: null, ai_scored: false },
      { name: 'Pace', level: null, ai_scored: false },
    ];
  }

  return [
    { name: 'Pace', level: null, ai_scored: false },
    { name: 'Finishing', level: null, ai_scored: false },
    { name: 'Dribbling', level: null, ai_scored: false },
    { name: 'Passing', level: null, ai_scored: false },
    { name: 'Physical', level: null, ai_scored: false },
    { name: 'Defense', level: null, ai_scored: false },
  ];
}

function buildSkills(position: string, raw: Record<string, unknown>): Skill[] {
  const scores = new Map<string, { level: number | null; ai_scored: boolean }>();

  const fromArray = raw.skills;
  if (Array.isArray(fromArray)) {
    for (const item of fromArray) {
      if (!item || typeof item !== 'object') continue;
      const row = item as Record<string, unknown>;
      const name = String(row.name ?? '').trim();
      if (!name) continue;
      const level = clampSkillLevel(row.level ?? row.score ?? row.value, null);
      const aiScoredRaw = row.ai_scored ?? row.aiScored;
      scores.set(normalizeSkillName(name), {
        level,
        ai_scored: aiScoredRaw == null ? level != null : Boolean(aiScoredRaw),
      });
    }
  }

  const fromMap = raw.skill_scores ?? raw.skillScores;
  if (fromMap && typeof fromMap === 'object' && !Array.isArray(fromMap)) {
    for (const [key, value] of Object.entries(fromMap as Record<string, unknown>)) {
      const level = clampSkillLevel(value, null);
      scores.set(normalizeSkillName(key), { level, ai_scored: level != null });
    }
  }

  return defaultSkills(position).map((skill) => {
    const found = skillAliases(skill.name).map((alias) => scores.get(alias)).find(Boolean);
    return found ? { ...skill, ...found } : skill;
  });
}

function cacheKey(playerId: string): string {
  return `${SKILL_CACHE_PREFIX}:${playerId}`;
}

async function loadCachedSkillScores(playerId: string): Promise<Record<string, number>> {
  if (Platform.OS === 'web') return {};
  try {
    const raw = await SecureStore.getItemAsync(cacheKey(playerId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      const level = clampSkillLevel(value, null);
      if (level != null) {
        out[normalizeSkillName(key)] = level;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function PlayerProfileScreen({ playerId }: PlayerProfileScreenProps) {
  const router = useRouter();
  const { token, user } = useAuth();
  const { info: showInfo, success: showSuccess, warning: showWarning, error: showError } = useToast();
  const isMountedRef = useRef(true);
  const scrollRef = useRef<ScrollView | null>(null);
  const sectionOffsetsRef = useRef<Record<string, number>>({});

  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [statsStyle, setStatsStyle] = useState<StatsStyle>('progress');
  const [showProfileCompletion, setShowProfileCompletion] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [player, setPlayer] = useState<PlayerProfile | null>(null);
  const [posts, setPosts] = useState<ProfilePost[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
  const [skills, setSkills] = useState<Skill[]>(() => defaultSkills(''));
  const [scoringSkillStatuses, setScoringSkillStatuses] = useState<Record<string, SkillScoringStatus>>({});
  const [postsPage, setPostsPage] = useState(1);
  const [postsTotalPages, setPostsTotalPages] = useState(1);
  const [isLoadingPosts, setIsLoadingPosts] = useState(true);
  const [isLoadingMorePosts, setIsLoadingMorePosts] = useState(false);
  const [scoutNotes, setScoutNotes] = useState<ScoutNoteResponse[]>([]);
  const [scoutNoteTitle, setScoutNoteTitle] = useState('');
  const [scoutNoteContent, setScoutNoteContent] = useState('');
  const [isSavingScoutNote, setIsSavingScoutNote] = useState(false);
  const [scoutNotesError, setScoutNotesError] = useState<string | null>(null);
  const [isAvatarUploading, setIsAvatarUploading] = useState(false);
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [profileDraft, setProfileDraft] = useState<ProfileEditorDraft | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [timelineDraft, setTimelineDraft] = useState<TimelineEditorDraft | null>(null);
  const [isSavingTimeline, setIsSavingTimeline] = useState(false);
  const [achievementDraft, setAchievementDraft] = useState<AchievementEditorDraft | null>(null);
  const [isSavingAchievement, setIsSavingAchievement] = useState(false);

  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');
  const brandColor = useThemeColor({}, 'brand');
  const brandForeground = useThemeColor({}, 'brandForeground');

  const resolvedPlayerId = playerId ?? user?.id ?? null;
  const isOwnProfile = !!user?.id && user.id === resolvedPlayerId;
  const canManageScoutNotes = user?.role === 'scout' && !!token && !!resolvedPlayerId;

  const scrollToSection = useCallback((section: string, delayMs = 80) => {
    setTimeout(() => {
      const y = sectionOffsetsRef.current[section] ?? 0;
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
    }, delayMs);
  }, []);

  const scrollToTop = useCallback(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, []);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const loadProfileData = useCallback(
    async (mountedCheck?: () => boolean) => {
      if (!resolvedPlayerId) {
        if (mountedCheck && !mountedCheck()) return;
        setError('Missing profile id.');
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        setIsLoadingPosts(true);

        const profilePromise = api.players.getById(resolvedPlayerId, token ?? undefined);
        const postsPromise = token
          ? api.posts.list(token, { page: 1, limit: PROFILE_PAGE_SIZE, userId: resolvedPlayerId })
          : api.posts.list(undefined, { page: 1, limit: PROFILE_PAGE_SIZE, userId: resolvedPlayerId });
        const videosPromise = token
          ? api.videos.list(token, { page: 1, limit: PROFILE_PAGE_SIZE })
          : Promise.resolve(null);
        const scoutNotesPromise = canManageScoutNotes
          ? api.scouts.notes.list(token, { playerId: resolvedPlayerId, page: 1, limit: 10 })
          : Promise.resolve(null);

        const [profileResponse, postsResponse, videosResponse, scoutNotesResponse] = await Promise.all([
          profilePromise,
          postsPromise,
          videosPromise,
          scoutNotesPromise,
        ]);

        if (mountedCheck && !mountedCheck()) return;

        const normalizedProfile = normalizePlayerProfile(profileResponse);
        const profileRecord = (profileResponse ?? {}) as unknown as Record<string, unknown>;
        const cachedScores = await loadCachedSkillScores(normalizedProfile.id);
        const normalizedSkills = buildSkills(normalizedProfile.position, profileRecord).map((skill) => {
          const cached = cachedScores[normalizeSkillName(skill.name)];
          return cached == null || skill.level != null ? skill : { ...skill, level: cached, ai_scored: true };
        });

        if (mountedCheck && !mountedCheck()) return;

        const normalizedPosts: ProfilePost[] = (postsResponse?.data ?? []).map((item: any) => ({
          id: String(item?.id ?? ''),
          caption: String(item?.caption ?? ''),
          createdAt: String(item?.created_at ?? item?.createdAt ?? new Date().toISOString()),
          mediaUrls: normalizePostMediaUrls(item),
        }));

        setPlayer(normalizedProfile);
        setSkills(normalizedSkills);
        setPosts(normalizedPosts);
        setVideos(videosResponse?.data ?? []);
        setScoutNotes(scoutNotesResponse?.data ?? []);
        setScoutNotesError(null);
        setPostsPage(postsResponse?.page ?? 1);
        setPostsTotalPages(postsResponse?.totalPages ?? 1);
        setError(null);
      } catch (err) {
        if (mountedCheck && !mountedCheck()) return;
        setError(err instanceof Error ? err.message : 'Failed to load profile');
      } finally {
        if (!mountedCheck || mountedCheck()) {
          setIsLoadingPosts(false);
        }
        if (!mountedCheck || mountedCheck()) {
          setIsLoading(false);
        }
      }
    },
    [canManageScoutNotes, resolvedPlayerId, token],
  );

  useEffect(() => {
    let mounted = true;

    void loadProfileData(() => mounted);

    return () => {
      mounted = false;
    };
  }, [loadProfileData]);

  const playableVideos = useMemo<Video[]>(() => {
    const fromVideosApi = videos.filter((video) => hasExtension(video.url, VIDEO_EXTENSIONS));
    if (fromVideosApi.length > 0) {
      return fromVideosApi;
    }

    return posts
      .flatMap((post) =>
        post.mediaUrls
          .filter((url) => hasExtension(url, VIDEO_EXTENSIONS))
          .map((url, index) => ({
            id: `${post.id}-video-${index}`,
            post_id: post.id,
            url,
            video_thumbnail_url: null,
            video_duration: 0,
            title: post.caption || 'Video',
            views_count: 0,
          })),
      )
      .filter((video) => video.url);
  }, [posts, videos]);

  const playerStats: PlayerStats | null = useMemo(() => {
    if (!player) {
      return null;
    }

    const latestStats = player.stats?.[0];
    if (latestStats) {
      return latestStats;
    }

    return {
      id: `${player.id}-stats`,
      player_id: player.id,
      matches_played: 0,
      goals: 0,
      assists: 0,
      yellow_cards: 0,
      red_cards: 0,
      clean_sheets: 0,
      avg_rating: player.ai_score > 0 ? Number(Math.min(5, Math.max(0, player.ai_score / 20)).toFixed(1)) : null,
      season_year: new Date().getFullYear(),
      created_at: player.created_at,
      updated_at: player.updated_at,
    };
  }, [player]);

  const achievements: Achievement[] = player?.achievements ?? [];
  const careerTimeline = player?.career_timeline ?? [];

  const loadMorePosts = useCallback(async () => {
    if (!token || isLoadingMorePosts || postsPage >= postsTotalPages) {
      return;
    }

    try {
      setIsLoadingMorePosts(true);
      const nextPage = postsPage + 1;
      const response = await api.posts.list(token, {
        page: nextPage,
        limit: PROFILE_PAGE_SIZE,
        userId: resolvedPlayerId,
      });
      const nextPosts: ProfilePost[] = (response.data ?? []).map((item: any) => ({
        id: String(item?.id ?? ''),
        caption: String(item?.caption ?? ''),
        createdAt: String(item?.created_at ?? item?.createdAt ?? new Date().toISOString()),
        mediaUrls: normalizePostMediaUrls(item),
      }));

      setPosts((prev) => {
        const map = new Map(prev.map((post) => [post.id, post]));
        nextPosts.forEach((post) => map.set(post.id, post));
        return Array.from(map.values());
      });
      setPostsPage(response.page ?? nextPage);
      setPostsTotalPages(response.totalPages ?? postsTotalPages);
    } finally {
      setIsLoadingMorePosts(false);
    }
  }, [isLoadingMorePosts, postsPage, postsTotalPages, resolvedPlayerId, token]);

  const handleScroll = useCallback(
    (event: any) => {
      const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
      const isNearBottom = layoutMeasurement.height + contentOffset.y >= contentSize.height - 220;
      if (!isNearBottom) {
        return;
      }

      if (activeTab === 'posts') {
        void loadMorePosts();
      }
    },
    [activeTab, loadMorePosts],
  );

  const onRefresh = async () => {
    setRefreshing(true);
    setIsLoadingPosts(true);
    await loadProfileData();
    setRefreshing(false);
  };

  const handleAvatarUpload = useCallback(async () => {
    if (!token) {
      showInfo('Please sign in before updating your profile photo.');
      return;
    }

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showError('Please allow gallery access to update your profile photo.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (result.canceled || !result.assets[0]) {
        return;
      }

      setIsAvatarUploading(true);
      const asset = result.assets[0];
      const compressed = await ImageManipulator.manipulateAsync(
        asset.uri,
        [{ resize: { width: PROFILE_AVATAR_UPLOAD_WIDTH } }],
        {
          compress: 0.8,
          format: ImageManipulator.SaveFormat.JPEG,
        },
      );
      const mimeType = DEFAULT_PROFILE_IMAGE_MIME;
      const fileName = asset.fileName ?? `profile-avatar-${Date.now()}.${extensionFromMime(mimeType)}`;
      const uploaded = await api.media.upload(
        token,
        {
          uri: compressed.uri,
          name: fileName,
          type: mimeType,
        },
        { resourceType: 'image' },
      );
      const saved = await api.profileMedia.uploadAvatar(token, uploaded.url);
      const nextUrl = saved.url || uploaded.url;

      setPlayer((prev) => (prev ? { ...prev, profile_picture_url: nextUrl } : prev));
      showSuccess('Profile photo updated.', 'Upload complete');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update profile photo.');
    } finally {
      setIsAvatarUploading(false);
    }
  }, [showError, showInfo, showSuccess, token]);

  const handleCoverUpload = useCallback(async () => {
    if (!token) {
      showInfo('Please sign in before updating your cover image.');
      return;
    }

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showError('Please allow gallery access to update your cover image.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.85,
      });

      if (result.canceled || !result.assets[0]) {
        return;
      }

      const asset = result.assets[0];
      const compressed = await ImageManipulator.manipulateAsync(
        asset.uri,
        [{ resize: { width: PROFILE_COVER_UPLOAD_WIDTH } }],
        {
          compress: 0.8,
          format: ImageManipulator.SaveFormat.JPEG,
        },
      );
      const mimeType = DEFAULT_PROFILE_IMAGE_MIME;
      const fileName = asset.fileName ?? `profile-cover-${Date.now()}.${extensionFromMime(mimeType)}`;
      const uploaded = await api.media.upload(
        token,
        {
          uri: compressed.uri,
          name: fileName,
          type: mimeType,
        },
        { resourceType: 'image' },
      );
      const saved = await api.profileMedia.uploadCover(token, uploaded.url);
      const nextUrl = saved.url || uploaded.url;

      setPlayer((prev) => (prev ? { ...prev, cover_image_url: nextUrl } : prev));
      showSuccess('Cover image updated.', 'Upload complete');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update cover image.');
    }
  }, [showError, showInfo, showSuccess, token]);

  const openProfileEditor = useCallback(() => {
    if (!player) return;
    setProfileDraft({
      fullName: player.full_name ?? '',
      dateOfBirth: player.date_of_birth ?? '',
      position: player.position ?? '',
      secondaryPositions: (player.secondary_positions ?? []).join(', '),
      preferredFoot: player.preferred_foot ?? 'right',
      heightCm: player.height_cm > 0 ? String(player.height_cm) : '',
      weightKg: player.weight_kg > 0 ? String(player.weight_kg) : '',
      nationality: player.nationality ?? '',
      city: player.city ?? '',
      country: player.country ?? '',
      clubName: player.club_name ?? '',
      availabilityStatus: player.availability_status ?? 'available',
      bio: player.bio ?? '',
    });
    setProfileEditorOpen(true);
  }, [player]);

  const saveProfileEditor = useCallback(async () => {
    if (!token || !profileDraft || isSavingProfile) return;

    setIsSavingProfile(true);
    try {
      const updated = await api.players.update(token, {
        fullName: profileDraft.fullName.trim(),
        dateOfBirth: profileDraft.dateOfBirth.trim(),
        position: profileDraft.position.trim(),
        secondaryPositions: splitCsv(profileDraft.secondaryPositions),
        preferredFoot: profileDraft.preferredFoot,
        heightCm: Number(profileDraft.heightCm || 0),
        weightKg: Number(profileDraft.weightKg || 0),
        nationality: profileDraft.nationality.trim(),
        city: profileDraft.city.trim(),
        country: profileDraft.country.trim(),
        clubName: profileDraft.clubName.trim(),
        availabilityStatus: profileDraft.availabilityStatus,
        bio: profileDraft.bio.trim(),
      });
      setPlayer(normalizePlayerProfile(updated));
      setProfileEditorOpen(false);
      showSuccess('Profile updated.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setIsSavingProfile(false);
    }
  }, [isSavingProfile, profileDraft, showError, showSuccess, token]);

  const openTimelineEditor = useCallback((item?: CareerTimelineItem) => {
    setTimelineDraft({
      id: item?.id,
      title: item?.title ?? '',
      description: item?.description ?? '',
      startDate: item?.start_date ?? new Date().toISOString().slice(0, 10),
      endDate: item?.end_date ?? '',
      isCurrent: item?.is_current ?? false,
      evidenceUrl: item?.evidence_url ?? '',
    });
  }, []);

  const saveTimelineEditor = useCallback(async () => {
    if (!token || !timelineDraft || isSavingTimeline) return;
    const title = timelineDraft.title.trim();
    if (!title || !timelineDraft.startDate.trim()) {
      showError('Add a title and start date for the timeline item.');
      return;
    }

    setIsSavingTimeline(true);
    try {
      const body = {
        title,
        description: timelineDraft.description.trim() || null,
        startDate: timelineDraft.startDate.trim(),
        endDate: timelineDraft.isCurrent ? null : timelineDraft.endDate.trim() || null,
        isCurrent: timelineDraft.isCurrent,
        evidenceUrl: timelineDraft.evidenceUrl.trim() || null,
      };
      const updated = timelineDraft.id
        ? await api.players.timeline.update(token, timelineDraft.id, body)
        : await api.players.timeline.create(token, body);
      setPlayer(normalizePlayerProfile(updated));
      setTimelineDraft(null);
      showSuccess('Career timeline updated.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to save timeline item.');
    } finally {
      setIsSavingTimeline(false);
    }
  }, [isSavingTimeline, showError, showSuccess, timelineDraft, token]);

  const deleteTimelineItem = useCallback(
    (item: CareerTimelineItem) => {
      if (!token) return;
      Alert.alert('Delete timeline item?', item.title, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const updated = await api.players.timeline.remove(token, item.id);
              setPlayer(normalizePlayerProfile(updated));
              showSuccess('Timeline item deleted.');
            } catch (err) {
              showError(err instanceof Error ? err.message : 'Failed to delete timeline item.');
            }
          },
        },
      ]);
    },
    [showError, showSuccess, token],
  );

  const openAchievementEditor = useCallback((achievement?: Achievement) => {
    setAchievementDraft({
      id: achievement?.id,
      title: achievement?.title ?? '',
      description: achievement?.description ?? '',
      year: achievement?.year ? String(achievement.year) : String(new Date().getFullYear()),
      competitionLevel: achievement?.competition_level ?? 'local',
      evidenceUrl: achievement?.evidence_url ?? '',
    });
  }, []);

  const saveAchievementEditor = useCallback(async () => {
    if (!token || !achievementDraft || isSavingAchievement) return;
    const year = Number(achievementDraft.year);
    if (!achievementDraft.title.trim() || !achievementDraft.description.trim() || !Number.isFinite(year)) {
      showError('Add an achievement title, description, and valid year.');
      return;
    }

    setIsSavingAchievement(true);
    try {
      const body = {
        title: achievementDraft.title.trim(),
        description: achievementDraft.description.trim(),
        year,
        competitionLevel: achievementDraft.competitionLevel,
        evidenceUrl: achievementDraft.evidenceUrl.trim() || null,
      };
      const updated = achievementDraft.id
        ? await api.players.achievements.update(token, achievementDraft.id, body)
        : await api.players.achievements.create(token, body);
      setPlayer(normalizePlayerProfile(updated));
      setAchievementDraft(null);
      showSuccess('Achievement saved.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to save achievement.');
    } finally {
      setIsSavingAchievement(false);
    }
  }, [achievementDraft, isSavingAchievement, showError, showSuccess, token]);

  const deleteAchievement = useCallback(
    (achievement: Achievement) => {
      if (!token) return;
      Alert.alert('Delete achievement?', achievement.title, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const updated = await api.players.achievements.remove(token, achievement.id);
              setPlayer(normalizePlayerProfile(updated));
              showSuccess('Achievement deleted.');
            } catch (err) {
              showError(err instanceof Error ? err.message : 'Failed to delete achievement.');
            }
          },
        },
      ]);
    },
    [showError, showSuccess, token],
  );

  const missingItems = useMemo(() => {
    const items: { id: string; label: string; onPress: () => void }[] = [];

    if (!player) {
      return items;
    }

    const openDetails = () => {
      setActiveTab('overview');
      openProfileEditor();
      scrollToSection('profile-details', 120);
    };
    const openStats = () => {
      setActiveTab('stats');
      scrollToSection('tab-content', 140);
    };
    const openTimeline = () => {
      setActiveTab('overview');
      openTimelineEditor();
      scrollToSection('timeline-editor', 140);
    };
    const expectedSkillKeys =
      player.position?.toLowerCase() === 'goalkeeper'
        ? ['diving', 'reflexes', 'handling', 'speed', 'kicking', 'positioning']
        : ['pace', 'dribbling', 'shooting', 'defending', 'passing', 'physical'];
    const scoredSkillKeys = new Set(
      skills
        .filter((skill) => skill.level != null && Number(skill.level) > 0)
        .flatMap((skill) => skillAliases(skill.name)),
    );
    const hasAllExpectedSkills = expectedSkillKeys.every((key) => scoredSkillKeys.has(key));

    if (!player.full_name?.trim()) {
      items.push({ id: 'full-name', label: 'Add your full name', onPress: openDetails });
    }
    if (!player.profile_picture_url) {
      items.push({
        id: 'profile-photo',
        label: 'Add profile photo',
        onPress: () => {
          scrollToTop();
          setTimeout(() => void handleAvatarUpload(), 180);
        },
      });
    }
    if (!player.cover_image_url) {
      items.push({
        id: 'cover-image',
        label: 'Add cover image',
        onPress: () => {
          scrollToTop();
          setTimeout(() => void handleCoverUpload(), 180);
        },
      });
    }
    if (!player.date_of_birth?.trim()) {
      items.push({ id: 'date-of-birth', label: 'Add your date of birth', onPress: openDetails });
    }
    if (!player.nationality?.trim()) {
      items.push({ id: 'nationality', label: 'Add your nationality', onPress: openDetails });
    }
    if (!player.position?.trim()) {
      items.push({ id: 'position', label: 'Add your playing position', onPress: openDetails });
    }
    if (!player.preferred_foot?.trim()) {
      items.push({ id: 'preferred-foot', label: 'Add your preferred foot', onPress: openDetails });
    }
    if (!(player.height_cm > 0)) {
      items.push({ id: 'height', label: 'Add your height', onPress: openDetails });
    }
    if (!(player.weight_kg > 0)) {
      items.push({ id: 'weight', label: 'Add your weight', onPress: openDetails });
    }
    if (!player.city?.trim() || !player.country?.trim()) {
      items.push({ id: 'location', label: 'Add your city and country', onPress: openDetails });
    }
    if (!player.club_name?.trim()) {
      items.push({ id: 'club-name', label: 'Add your club name', onPress: openDetails });
    }
    if (!player.availability_status?.trim()) {
      items.push({ id: 'availability', label: 'Add your availability status', onPress: openDetails });
    }
    if (!player.bio?.trim()) {
      items.push({ id: 'player-bio', label: 'Add your bio', onPress: openDetails });
    }
    if (careerTimeline.length === 0) {
      items.push({ id: 'career-timeline', label: 'Add a career timeline item', onPress: openTimeline });
    }
    if (player.total_posts <= 0) {
      items.push({
        id: 'first-post',
        label: 'Create your first post',
        onPress: () => router.push('/post/create' as any),
      });
    }
    if (playableVideos.length === 0) {
      items.push({
        id: 'video-highlights',
        label: 'Add video highlights',
        onPress: () => router.push('/post/create' as any),
      });
    }
    if (!(player.ai_score > 0) || !hasAllExpectedSkills) {
      items.push({
        id: 'skill-scores',
        label: 'Score your skills with video evidence',
        onPress: openStats,
      });
    }
    return items;
  }, [
    careerTimeline.length,
    handleAvatarUpload,
    handleCoverUpload,
    openProfileEditor,
    openTimelineEditor,
    playableVideos.length,
    player,
    router,
    scrollToSection,
    scrollToTop,
    skills,
  ]);

  const handleCreateScoutNote = useCallback(async () => {
    const title = scoutNoteTitle.trim();
    const content = scoutNoteContent.trim();

    if (!token || !resolvedPlayerId || !title || !content) {
      return;
    }

    try {
      setIsSavingScoutNote(true);
      const note = await api.scouts.notes.create(token, {
        playerId: resolvedPlayerId,
        title,
        content,
        isPrivate: true,
      });
      setScoutNotes((prev) => [note, ...prev]);
      setScoutNoteTitle('');
      setScoutNoteContent('');
      setScoutNotesError(null);
      showSuccess('Scout note saved.', 'Note created');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save scout note';
      setScoutNotesError(message);
      showError(message, 'Scout note failed');
    } finally {
      setIsSavingScoutNote(false);
    }
  }, [resolvedPlayerId, scoutNoteContent, scoutNoteTitle, showError, showSuccess, token]);

  const handleDeleteScoutNote = useCallback(
    async (noteId: string) => {
      if (!token) return;

      try {
        await api.scouts.notes.remove(token, noteId);
        setScoutNotes((prev) => prev.filter((note) => note.id !== noteId));
        setScoutNotesError(null);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to delete scout note';
        setScoutNotesError(message);
        showError(message, 'Scout note failed');
      }
    },
    [showError, token],
  );

  const handleSkillScoringSubmit = useCallback(
    (submission: SkillScoreSubmission) => {
      const normalizedSkillName = normalizeSkillName(submission.skillName);

      if (!token) {
        showError('Please sign in again before starting AI scoring.', 'Scoring unavailable');
        return;
      }

      setScoringSkillStatuses((prev) => ({
        ...prev,
        [normalizedSkillName]: 'uploading',
      }));
      showInfo(`${submission.skillName} upload started. You can keep using the app.`, 'Uploading media');

      void (async () => {
        try {
          const mediaEntries = Object.entries(submission.files).filter((entry): entry is [string, PickedFile] =>
            Boolean(entry[1]?.uri),
          );

          if (isMountedRef.current) {
            setScoringSkillStatuses((prev) => ({
              ...prev,
              [normalizedSkillName]: 'uploading',
            }));
          }

          const uploadedPairs = await Promise.all(
            mediaEntries.map(async ([key, file]) => {
              const uploadFile = buildSkillUploadFile(file, key);
              const uploaded = await api.media.upload(token, uploadFile.upload, {
                resourceType: uploadFile.resourceType,
              });
              return [
                key,
                {
                  url: uploaded.url,
                  mimeType: uploaded.mimeType ?? uploadFile.upload.type,
                  fileName: uploaded.fileName ?? uploadFile.upload.name,
                  sizeBytes: uploaded.size,
                },
              ] as const;
            }),
          );

          const submitResponse = await api.ai.submitSkillScoring(token, {
            skill: submission.skillName,
            media: Object.fromEntries(uploadedPairs),
            heightCm: submission.heightCm,
          });

          if (!submitResponse.supported) {
            showWarning('This skill is not supported yet. Try pace, passing, finishing, dribbling, or physical.', 'Not supported');
            return;
          }

          if (isMountedRef.current) {
            setScoringSkillStatuses((prev) => ({
              ...prev,
              [normalizedSkillName]: 'queued',
            }));
          }

          showInfo(`${submission.skillName} scoring is queued. We will update your profile when it finishes.`, 'Scoring queued');

          for (let attempt = 0; attempt < 36; attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, attempt === 0 ? 2500 : 5000));
            const job = await api.ai.getSkillScoringJob(token, submitResponse.scoringJobId);
            const status = job.status;

            if (!isMountedRef.current) return;

            if (status === 'queued' || status === 'processing') {
              setScoringSkillStatuses((prev) => ({
                ...prev,
                [normalizedSkillName]: status === 'queued' ? 'queued' : 'scoring',
              }));
              continue;
            }

            if (status === 'completed') {
              const score = Number(job.score);
              const completedSkillKey = normalizeJobSkillKey(job as unknown as Record<string, unknown>);
              const targetSkillKey = completedSkillKey || submission.normalizedSkill;

              if (Number.isFinite(score)) {
                setSkills((prev) => {
                  const next = prev.map((skill) => {
                    const aliases = skillAliases(skill.name);
                    return aliases.includes(targetSkillKey)
                      ? { ...skill, level: Math.round(score), ai_scored: true }
                      : skill;
                  });

                  return next;
                });
              }

              await loadProfileData();
              showSuccess(`${submission.skillName} scoring is complete.`, 'Scoring complete');
              return;
            }

            const failureReason = job.failureReason ?? job.failure_reason;
            showError(failureReason || 'The scoring job failed. Try another upload.', 'Scoring failed');
            return;
          }

          showInfo('Scoring is still running. Check your notifications or refresh this profile later.', 'Still scoring');
        } catch (err) {
          showError(err instanceof Error ? err.message : 'Try again.', 'Scoring failed');
        } finally {
          if (isMountedRef.current) {
            setScoringSkillStatuses((prev) => {
              const next = { ...prev };
              delete next[normalizedSkillName];
              return next;
            });
          }
        }
      })();
    },
    [loadProfileData, showError, showInfo, showSuccess, showWarning, token],
  );

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor }]}>
        <PlayerProfileSkeleton />
      </View>
    );
  }

  if (error || !player || !playerStats) {
    return (
      <View style={[styles.centered, { backgroundColor }]}>
        <ErrorState title="Unable to load profile" message={error ?? 'Unknown error'} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor }]}>
      <ScrollView
        ref={scrollRef}
        style={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        onScroll={handleScroll}
        scrollEventThrottle={120}
      >
        <ProfileHeader
          player={player}
          isOwnProfile={isOwnProfile}
          isAvatarUploading={isAvatarUploading}
          onAvatarPress={handleAvatarUpload}
        />

        {showProfileCompletion && (
          <View style={styles.content}>
            <ProfileCompletion
              completeness={player.profile_completeness}
              missingItems={player.profile_completeness < 100 ? missingItems : []}
              onDismiss={() => setShowProfileCompletion(false)}
            />
          </View>
        )}

        <QuickStatsCard stats={playerStats} />

        <ActionButtons targetUserId={resolvedPlayerId} targetRole="player" isOwnProfile={isOwnProfile} />

        {isOwnProfile ? (
          <View
            style={styles.content}
            onLayout={(event) => {
              sectionOffsetsRef.current['profile-details'] = event.nativeEvent.layout.y;
            }}
          >
            <View style={[styles.editCard, { backgroundColor: cardColor, borderColor }]}>
              <View style={styles.editCardHeader}>
                <View>
                  <Text style={[styles.editCardTitle, { color: textColor }]}>Profile Details</Text>
                  <Text style={[styles.editCardSubtitle, { color: textSecondary }]}>Keep your public profile current.</Text>
                </View>
                <TouchableOpacity onPress={openProfileEditor} activeOpacity={0.75}>
                  <Text style={[styles.editLink, { color: brandColor }]}>{profileEditorOpen ? '' : 'Edit'}</Text>
                </TouchableOpacity>
              </View>

              {profileEditorOpen && profileDraft ? (
                <View style={styles.editForm}>
                  <TextInput
                    style={[styles.editInput, { borderColor, color: textColor }]}
                    value={profileDraft.fullName}
                    onChangeText={(fullName) => setProfileDraft((prev) => (prev ? { ...prev, fullName } : prev))}
                    placeholder="Full name"
                    placeholderTextColor={textSecondary}
                  />
                  <View style={styles.editRow}>
                    <TextInput
                      style={[styles.editInput, styles.editHalfInput, { borderColor, color: textColor }]}
                      value={profileDraft.position}
                      onChangeText={(position) => setProfileDraft((prev) => (prev ? { ...prev, position } : prev))}
                      placeholder="Position"
                      placeholderTextColor={textSecondary}
                    />
                    <TextInput
                      style={[styles.editInput, styles.editHalfInput, { borderColor, color: textColor }]}
                      value={profileDraft.dateOfBirth}
                      onChangeText={(dateOfBirth) => setProfileDraft((prev) => (prev ? { ...prev, dateOfBirth } : prev))}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={textSecondary}
                    />
                  </View>
                  <TextInput
                    style={[styles.editInput, { borderColor, color: textColor }]}
                    value={profileDraft.secondaryPositions}
                    onChangeText={(secondaryPositions) =>
                      setProfileDraft((prev) => (prev ? { ...prev, secondaryPositions } : prev))
                    }
                    placeholder="Secondary positions, comma separated"
                    placeholderTextColor={textSecondary}
                  />
                  <View style={styles.editRow}>
                    <TextInput
                      style={[styles.editInput, styles.editHalfInput, { borderColor, color: textColor }]}
                      value={profileDraft.heightCm}
                      onChangeText={(heightCm) => setProfileDraft((prev) => (prev ? { ...prev, heightCm } : prev))}
                      keyboardType="numeric"
                      placeholder="Height cm"
                      placeholderTextColor={textSecondary}
                    />
                    <TextInput
                      style={[styles.editInput, styles.editHalfInput, { borderColor, color: textColor }]}
                      value={profileDraft.weightKg}
                      onChangeText={(weightKg) => setProfileDraft((prev) => (prev ? { ...prev, weightKg } : prev))}
                      keyboardType="numeric"
                      placeholder="Weight kg"
                      placeholderTextColor={textSecondary}
                    />
                  </View>
                  <View style={styles.editRow}>
                    <TextInput
                      style={[styles.editInput, styles.editHalfInput, { borderColor, color: textColor }]}
                      value={profileDraft.city}
                      onChangeText={(city) => setProfileDraft((prev) => (prev ? { ...prev, city } : prev))}
                      placeholder="City"
                      placeholderTextColor={textSecondary}
                    />
                    <TextInput
                      style={[styles.editInput, styles.editHalfInput, { borderColor, color: textColor }]}
                      value={profileDraft.country}
                      onChangeText={(country) => setProfileDraft((prev) => (prev ? { ...prev, country } : prev))}
                      placeholder="Country"
                      placeholderTextColor={textSecondary}
                    />
                  </View>
                  <TextInput
                    style={[styles.editInput, { borderColor, color: textColor }]}
                    value={profileDraft.nationality}
                    onChangeText={(nationality) => setProfileDraft((prev) => (prev ? { ...prev, nationality } : prev))}
                    placeholder="Nationality"
                    placeholderTextColor={textSecondary}
                  />
                  <TextInput
                    style={[styles.editInput, { borderColor, color: textColor }]}
                    value={profileDraft.clubName}
                    onChangeText={(clubName) => setProfileDraft((prev) => (prev ? { ...prev, clubName } : prev))}
                    placeholder="Club name"
                    placeholderTextColor={textSecondary}
                  />
                  <View style={styles.segmentRow}>
                    {(['left', 'right', 'both'] as PreferredFoot[]).map((foot) => (
                      <TouchableOpacity
                        key={foot}
                        style={[
                          styles.segmentButton,
                          {
                            borderColor,
                            backgroundColor: profileDraft.preferredFoot === foot ? brandColor : 'transparent',
                          },
                        ]}
                        onPress={() => setProfileDraft((prev) => (prev ? { ...prev, preferredFoot: foot } : prev))}
                      >
                        <Text style={{ color: profileDraft.preferredFoot === foot ? brandForeground : textColor }}>{foot}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <View style={styles.segmentRow}>
                    {(['available', 'trialing', 'contracted'] as AvailabilityStatus[]).map((status) => (
                      <TouchableOpacity
                        key={status}
                        style={[
                          styles.segmentButton,
                          {
                            borderColor,
                            backgroundColor: profileDraft.availabilityStatus === status ? brandColor : 'transparent',
                          },
                        ]}
                        onPress={() => setProfileDraft((prev) => (prev ? { ...prev, availabilityStatus: status } : prev))}
                      >
                        <Text style={{ color: profileDraft.availabilityStatus === status ? brandForeground : textColor }}>
                          {status}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TextInput
                    style={[styles.editInput, styles.editTextArea, { borderColor, color: textColor }]}
                    value={profileDraft.bio}
                    onChangeText={(bio) => setProfileDraft((prev) => (prev ? { ...prev, bio } : prev))}
                    placeholder="Bio"
                    placeholderTextColor={textSecondary}
                    multiline
                  />
                  <View style={styles.editActions}>
                    <TouchableOpacity
                      style={[styles.secondaryEditButton, { borderColor }]}
                      onPress={() => setProfileEditorOpen(false)}
                    >
                      <Text style={[styles.secondaryEditButtonText, { color: textColor }]}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.primaryEditButton, { backgroundColor: brandColor }]}
                      onPress={saveProfileEditor}
                      disabled={isSavingProfile}
                    >
                      <Text style={[styles.primaryEditButtonText, { color: brandForeground }]}>
                        {isSavingProfile ? 'Saving...' : 'Save'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        {canManageScoutNotes && (
          <View style={styles.content}>
            <View style={[styles.scoutNotesCard, { backgroundColor: cardColor, borderColor }]}>
              <Text style={[styles.scoutNotesTitle, { color: textColor }]}>Scout Notes</Text>
              {scoutNotesError ? <Text style={[styles.scoutNotesError, { color: textSecondary }]}>{scoutNotesError}</Text> : null}

              <TextInput
                value={scoutNoteTitle}
                onChangeText={setScoutNoteTitle}
                placeholder="Note title"
                placeholderTextColor={textSecondary}
                style={[styles.scoutNoteInput, { color: textColor, borderColor }]}
              />
              <TextInput
                value={scoutNoteContent}
                onChangeText={setScoutNoteContent}
                placeholder="Private scouting note"
                placeholderTextColor={textSecondary}
                multiline
                style={[styles.scoutNoteInput, styles.scoutNoteBodyInput, { color: textColor, borderColor }]}
              />
              <TouchableOpacity
                style={[
                  styles.scoutNoteButton,
                  { backgroundColor: brandColor, opacity: isSavingScoutNote || !scoutNoteTitle.trim() || !scoutNoteContent.trim() ? 0.55 : 1 },
                ]}
                activeOpacity={0.8}
                disabled={isSavingScoutNote || !scoutNoteTitle.trim() || !scoutNoteContent.trim()}
                onPress={handleCreateScoutNote}
              >
                <Text style={[styles.scoutNoteButtonText, { color: brandForeground }]}>
                  {isSavingScoutNote ? 'Saving...' : 'Save Note'}
                </Text>
              </TouchableOpacity>

              {scoutNotes.length === 0 ? (
                <Text style={[styles.scoutNotesEmpty, { color: textSecondary }]}>No scout notes for this player yet.</Text>
              ) : (
                scoutNotes.map((note) => (
                  <View key={note.id} style={[styles.scoutNoteItem, { borderColor }]}>
                    <View style={styles.scoutNoteItemHeader}>
                      <Text style={[styles.scoutNoteItemTitle, { color: textColor }]}>{note.title}</Text>
                      <TouchableOpacity onPress={() => handleDeleteScoutNote(note.id)} activeOpacity={0.7}>
                        <Text style={[styles.scoutNoteDelete, { color: brandColor }]}>Delete</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={[styles.scoutNoteItemContent, { color: textSecondary }]}>{note.content}</Text>
                  </View>
                ))
              )}
            </View>
          </View>
        )}

        {isOwnProfile && timelineDraft ? (
          <View
            style={styles.content}
            onLayout={(event) => {
              sectionOffsetsRef.current['timeline-editor'] = event.nativeEvent.layout.y;
            }}
          >
            <View style={[styles.editCard, { backgroundColor: cardColor, borderColor }]}>
              <View style={styles.editCardHeader}>
                <Text style={[styles.editCardTitle, { color: textColor }]}>
                  {timelineDraft.id ? 'Edit Timeline Item' : 'Add Timeline Item'}
                </Text>
                <TouchableOpacity onPress={() => setTimelineDraft(null)} activeOpacity={0.75}>
                  <Text style={[styles.editLink, { color: brandColor }]}>Close</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.editForm}>
                <TextInput
                  style={[styles.editInput, { borderColor, color: textColor }]}
                  value={timelineDraft.title}
                  onChangeText={(title) => setTimelineDraft((prev) => (prev ? { ...prev, title } : prev))}
                  placeholder="Title, e.g. Joined U19 academy"
                  placeholderTextColor={textSecondary}
                />
                <View style={styles.editRow}>
                  <TextInput
                    style={[styles.editInput, styles.editHalfInput, { borderColor, color: textColor }]}
                    value={timelineDraft.startDate}
                    onChangeText={(startDate) => setTimelineDraft((prev) => (prev ? { ...prev, startDate } : prev))}
                    placeholder="Start YYYY-MM-DD"
                    placeholderTextColor={textSecondary}
                  />
                  <TextInput
                    style={[styles.editInput, styles.editHalfInput, { borderColor, color: textColor }]}
                    value={timelineDraft.endDate}
                    onChangeText={(endDate) => setTimelineDraft((prev) => (prev ? { ...prev, endDate } : prev))}
                    placeholder="End YYYY-MM-DD"
                    placeholderTextColor={textSecondary}
                    editable={!timelineDraft.isCurrent}
                  />
                </View>
                <TouchableOpacity
                  style={[styles.checkboxRow, { borderColor }]}
                  onPress={() => setTimelineDraft((prev) => (prev ? { ...prev, isCurrent: !prev.isCurrent, endDate: '' } : prev))}
                >
                  <View style={[styles.checkbox, { borderColor, backgroundColor: timelineDraft.isCurrent ? brandColor : 'transparent' }]} />
                  <Text style={[styles.checkboxText, { color: textColor }]}>Current role/team</Text>
                </TouchableOpacity>
                <TextInput
                  style={[styles.editInput, styles.editTextArea, { borderColor, color: textColor }]}
                  value={timelineDraft.description}
                  onChangeText={(description) => setTimelineDraft((prev) => (prev ? { ...prev, description } : prev))}
                  placeholder="Description"
                  placeholderTextColor={textSecondary}
                  multiline
                />
                <TextInput
                  style={[styles.editInput, { borderColor, color: textColor }]}
                  value={timelineDraft.evidenceUrl}
                  onChangeText={(evidenceUrl) => setTimelineDraft((prev) => (prev ? { ...prev, evidenceUrl } : prev))}
                  placeholder="Evidence URL"
                  placeholderTextColor={textSecondary}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <View style={styles.editActions}>
                  <TouchableOpacity style={[styles.secondaryEditButton, { borderColor }]} onPress={() => setTimelineDraft(null)}>
                    <Text style={[styles.secondaryEditButtonText, { color: textColor }]}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.primaryEditButton, { backgroundColor: brandColor }]}
                    onPress={saveTimelineEditor}
                    disabled={isSavingTimeline}
                  >
                    <Text style={[styles.primaryEditButtonText, { color: brandForeground }]}>
                      {isSavingTimeline ? 'Saving...' : 'Save'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        ) : null}

        {isOwnProfile && achievementDraft ? (
          <View style={styles.content}>
            <View style={[styles.editCard, { backgroundColor: cardColor, borderColor }]}>
              <View style={styles.editCardHeader}>
                <Text style={[styles.editCardTitle, { color: textColor }]}>
                  {achievementDraft.id ? 'Edit Achievement' : 'Add Achievement'}
                </Text>
                <TouchableOpacity onPress={() => setAchievementDraft(null)} activeOpacity={0.75}>
                  <Text style={[styles.editLink, { color: brandColor }]}>Close</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.editForm}>
                <TextInput
                  style={[styles.editInput, { borderColor, color: textColor }]}
                  value={achievementDraft.title}
                  onChangeText={(title) => setAchievementDraft((prev) => (prev ? { ...prev, title } : prev))}
                  placeholder="Achievement title"
                  placeholderTextColor={textSecondary}
                />
                <TextInput
                  style={[styles.editInput, styles.editTextArea, { borderColor, color: textColor }]}
                  value={achievementDraft.description}
                  onChangeText={(description) => setAchievementDraft((prev) => (prev ? { ...prev, description } : prev))}
                  placeholder="Description"
                  placeholderTextColor={textSecondary}
                  multiline
                />
                <TextInput
                  style={[styles.editInput, { borderColor, color: textColor }]}
                  value={achievementDraft.year}
                  onChangeText={(year) => setAchievementDraft((prev) => (prev ? { ...prev, year } : prev))}
                  keyboardType="numeric"
                  placeholder="Year"
                  placeholderTextColor={textSecondary}
                />
                <View style={styles.segmentRow}>
                  {(['local', 'regional', 'national', 'international'] as Achievement['competition_level'][]).map((level) => (
                    <TouchableOpacity
                      key={level}
                      style={[
                        styles.segmentButton,
                        {
                          borderColor,
                          backgroundColor: achievementDraft.competitionLevel === level ? brandColor : 'transparent',
                        },
                      ]}
                      onPress={() => setAchievementDraft((prev) => (prev ? { ...prev, competitionLevel: level } : prev))}
                    >
                      <Text style={{ color: achievementDraft.competitionLevel === level ? brandForeground : textColor }}>
                        {level}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={[styles.editInput, { borderColor, color: textColor }]}
                  value={achievementDraft.evidenceUrl}
                  onChangeText={(evidenceUrl) => setAchievementDraft((prev) => (prev ? { ...prev, evidenceUrl } : prev))}
                  placeholder="Evidence URL"
                  placeholderTextColor={textSecondary}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                <View style={styles.editActions}>
                  <TouchableOpacity
                    style={[styles.secondaryEditButton, { borderColor }]}
                    onPress={() => setAchievementDraft(null)}
                  >
                    <Text style={[styles.secondaryEditButtonText, { color: textColor }]}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.primaryEditButton, { backgroundColor: brandColor }]}
                    onPress={saveAchievementEditor}
                    disabled={isSavingAchievement}
                  >
                    <Text style={[styles.primaryEditButtonText, { color: brandForeground }]}>
                      {isSavingAchievement ? 'Saving...' : 'Save'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        ) : null}

        <ProfileTabs activeTab={activeTab} onTabChange={setActiveTab} />

        <View
          style={styles.content}
          onLayout={(event) => {
            sectionOffsetsRef.current['tab-content'] = event.nativeEvent.layout.y;
          }}
        >
          {activeTab === 'overview' && (
            <>
              <OverviewTab
                player={player}
                achievements={achievements}
                isOwnProfile={isOwnProfile}
                onEditProfile={openProfileEditor}
                onAddAchievement={() => openAchievementEditor()}
                onEditAchievement={openAchievementEditor}
                onDeleteAchievement={deleteAchievement}
              />
              <CareerTimeline
                isOwnProfile={isOwnProfile}
                onAdd={() => openTimelineEditor()}
                onEdit={(item) => {
                  const found = careerTimeline.find((entry) => entry.id === item.id);
                  if (found) openTimelineEditor(found);
                }}
                onDelete={(item) => {
                  const found = careerTimeline.find((entry) => entry.id === item.id);
                  if (found) deleteTimelineItem(found);
                }}
                data={careerTimeline.map((item) => ({
                  id: item.id,
                  year: item.start_date.slice(0, 4),
                  title: item.title,
                  club: item.is_current ? 'Current' : [item.start_date, item.end_date].filter(Boolean).join(' - '),
                  description: item.description ?? undefined,
                }))}
              />
            </>
          )}

          {activeTab === 'posts' && (
            <PostsTab
              posts={posts}
              isLoading={isLoadingPosts}
              isLoadingMore={isLoadingMorePosts}
              hasMore={postsPage < postsTotalPages}
              onPostPress={(post) => {
                router.push(`/post/${post.id}`);
              }}
            />
          )}

          {activeTab === 'stats' && (
            <StatsTab
              skills={skills}
              style={statsStyle}
              onStyleChange={setStatsStyle}
              position={player.position}
              scoringSkillStatuses={scoringSkillStatuses}
              onSkillScoringSubmit={handleSkillScoringSubmit}
            />
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  scoutNotesCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 10,
  },
  scoutNotesTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  scoutNotesError: {
    fontSize: 13,
  },
  scoutNoteInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  scoutNoteBodyInput: {
    minHeight: 86,
    textAlignVertical: 'top',
  },
  scoutNoteButton: {
    alignItems: 'center',
    borderRadius: 8,
    paddingVertical: 12,
  },
  scoutNoteButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  scoutNotesEmpty: {
    fontSize: 14,
  },
  scoutNoteItem: {
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 4,
  },
  scoutNoteItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  scoutNoteItemTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  scoutNoteDelete: {
    fontSize: 13,
    fontWeight: '600',
  },
  scoutNoteItemContent: {
    fontSize: 14,
    lineHeight: 20,
  },
  editCard: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 16,
    gap: 12,
  },
  editCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  editCardTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  editCardSubtitle: {
    marginTop: 2,
    fontSize: 13,
  },
  editLink: {
    fontSize: 13,
    fontWeight: '800',
  },
  editForm: {
    gap: 10,
  },
  editInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  editTextArea: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  editRow: {
    flexDirection: 'row',
    gap: 10,
  },
  editHalfInput: {
    flex: 1,
  },
  segmentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  segmentButton: {
    minHeight: 36,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxRow: {
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1,
  },
  checkboxText: {
    fontSize: 14,
    fontWeight: '600',
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  secondaryEditButton: {
    minHeight: 40,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryEditButtonText: {
    fontSize: 13,
    fontWeight: '800',
  },
  primaryEditButton: {
    minHeight: 40,
    borderRadius: 8,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryEditButtonText: {
    fontSize: 13,
    fontWeight: '800',
  },
});
