import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { api } from '@/lib';
import { resolveAvatarUrl } from '@/lib/mediaUrls';
import { calculateAge } from '@/utils';

import { CTASection } from './components/CTASection';
import { EventCard } from './components/EventCard';
import { HeroSection } from './components/HeroSection';
import {
  EventListSkeleton,
  HighlightListSkeleton,
  PlayerGridSkeleton,
  SectionHeaderSkeleton,
} from './components/HomeSkeletons';
import { PlayerCard } from './components/PlayerCard';
import { SectionHeader } from './components/SectionHeader';
import { StatsSection } from './components/StatsSection';
import { TrendingPlayerCard } from './components/TrendingPlayerCard';
import { VideoHighlight } from './components/VideoHighlight';

import type { PostResponse } from '@/types';

export function HomeScreen() {
  const router = useRouter();
  const backgroundColor = useThemeColor({}, 'background');
  const brand = useThemeColor({}, 'brand');
  const textSecondary = useThemeColor({}, 'textSecondary');

  const { token } = useAuth();
  const { info: showInfo } = useToast();
  const [featuredPlayers, setFeaturedPlayers] = useState<React.ComponentProps<typeof PlayerCard>[]>([]);
  const [trendingPlayers, setTrendingPlayers] = useState<React.ComponentProps<typeof TrendingPlayerCard>[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<React.ComponentProps<typeof EventCard>[]>([]);
  const [highlights, setHighlights] = useState<PostResponse[]>([]);
  const [featuredLoading, setFeaturedLoading] = useState(true);
  const [trendingLoading, setTrendingLoading] = useState(true);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [highlightsLoading, setHighlightsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const renderEmptyMessage = (message: string) => (
    <Text style={[styles.emptyMessage, { color: textSecondary }]}>{message}</Text>
  );

  useEffect(() => {
    let isCancelled = false;

    const mapPlayer = (p: any) => {
      const fullName = p.full_name ?? p.fullName ?? 'Unknown';
      const dob = p.date_of_birth ?? p.dateOfBirth ?? '';
      const position = p.position ?? p.secondary_positions?.[0] ?? p.secondaryPositions?.[0] ?? 'Unknown';

      const city = p.city ?? '';
      const country = p.country ?? '';
      const location = [city, country].filter(Boolean).join(', ');

      const aiScoreRaw = p.ai_score ?? p.aiScore ?? 0;
      const aiScore = Number(aiScoreRaw) || 0;

      const verified = p.is_verified ?? p.isVerified ?? false;
      const views = Number(p.total_views ?? p.totalViews ?? 0) || 0;
      const likes = Number(p.total_likes ?? p.totalLikes ?? 0) || 0;
      const avatarUrl = resolveAvatarUrl(
        p.profile_picture_url ?? p.profilePictureUrl ?? p.avatarUrl ?? p.avatar_url,
      );

      return {
        name: fullName,
        position,
        age: dob ? calculateAge(String(dob).slice(0, 10)) : 0,
        location,
        rating: aiScore,
        verified: Boolean(verified),
        views,
        likes,
        aiScore,
        avatarUrl,
      };
    };

    const loadFeaturedPlayers = async () => {
      setFeaturedLoading(true);
      try {
        const payload = await api.players.featured({ limit: 4, token: token ?? undefined });
        if (isCancelled) return;

        const featuredList = Array.isArray(payload) ? payload : [];

        if (featuredList.length === 0) {
          const fallback = await api.players.list({ page: 1, limit: 4 });
          if (isCancelled) return;
          const mappedFallback = (fallback?.data ?? []).map(mapPlayer).map((m) => ({
            name: m.name,
            position: m.position,
            age: m.age,
            location: m.location,
            rating: m.rating,
            verified: m.verified,
          }));
          setFeaturedPlayers(mappedFallback);
          return;
        }

        const mapped = featuredList.map(mapPlayer).map((m) => ({
          name: m.name,
          position: m.position,
          age: m.age,
          location: m.location,
          rating: m.rating,
          verified: m.verified,
        }));
        setFeaturedPlayers(mapped);
      } catch {
        setFeaturedPlayers([]);
      } finally {
        if (!isCancelled) setFeaturedLoading(false);
      }
    };

    const loadTrendingPlayers = async () => {
      setTrendingLoading(true);
      try {
        const payload = await api.players.list({ page: 1, limit: 20 });
        if (isCancelled) return;

        const mapped = (payload?.data ?? []).map(mapPlayer);
        const sorted = [...mapped].sort((a, b) => {
          if (b.views !== a.views) return b.views - a.views;
          return b.likes - a.likes;
        });

        const baseline = Math.max(1, sorted[Math.min(sorted.length - 1, 3)]?.views ?? 1);

        setTrendingPlayers(
          sorted.slice(0, 4).map((p) => ({
            name: p.name,
            position: p.position,
            views: p.views,
            likes: p.likes,
            trend: Math.max(1, Math.round((p.views / baseline) * 10)),
            verified: p.verified,
            avatarUrl: p.avatarUrl,
          })),
        );
      } catch {
        setTrendingPlayers([]);
      } finally {
        if (!isCancelled) setTrendingLoading(false);
      }
    };

    const loadHighlights = async () => {
      setHighlightsLoading(true);
      try {
        const payload = await api.posts.highlights(token ?? undefined, { page: 1, limit: 3 });
        if (isCancelled) return;

        const highlightData = payload?.data ?? [];
        if (highlightData.length > 0) {
          setHighlights(highlightData);
          return;
        }

        const fallback = await api.posts.trending(token ?? undefined, { page: 1, limit: 3 });
        if (isCancelled) return;
        setHighlights(fallback?.data ?? []);
      } catch {
        setHighlights([]);
      } finally {
        if (!isCancelled) setHighlightsLoading(false);
      }
    };

    const loadEvents = async () => {
      setEventsLoading(true);
      try {
        const resp = await api.events.list({
          status: 'approved',
          limit: 20,
          token: token ?? undefined,
        });
        if (isCancelled) return;

        const events = Array.isArray(resp) ? resp : (resp?.data ?? []);
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const upcoming = events
          .filter((e: any) => {
            const start = e.start_date ?? e.startDate ?? '';
            if (!start) return false;
            const startDate = new Date(String(start).slice(0, 10));
            startDate.setHours(0, 0, 0, 0);
            return startDate >= today;
          })
          .sort((a: any, b: any) => {
            const sa = String(a.start_date ?? a.startDate ?? '').slice(0, 10);
            const sb = String(b.start_date ?? b.startDate ?? '').slice(0, 10);
            return sa.localeCompare(sb);
          })
          .slice(0, 3);

        const mapped = upcoming.map((e: any) => {
          const title = e.title ?? 'Event';
          const eventType = e.event_type ?? e.eventType ?? 'tournament';

          const startDate = e.start_date ?? e.startDate ?? '';
          const dateStr = startDate ? String(startDate).slice(0, 10) : '';

          const venueCity = e.venue?.city ?? '';
          const venueCountry = e.venue?.country ?? '';
          const location = [venueCity, venueCountry].filter(Boolean).join(', ');

          const participants = Number(e.participant_count ?? e.participantCount ?? 0);

          return {
            title,
            date: dateStr,
            location: location || (e.venue?.name ?? ''),
            type: eventType,
            participants: Number.isFinite(participants) ? participants : 0,
          };
        });

        setUpcomingEvents(mapped);
      } catch {
        setUpcomingEvents([]);
      } finally {
        if (!isCancelled) setEventsLoading(false);
      }
    };

    loadFeaturedPlayers();
    loadTrendingPlayers();
    loadEvents();
    loadHighlights();

    return () => {
      isCancelled = true;
    };
  }, [token, reloadTick]);

  useEffect(() => {
    if (refreshing && !featuredLoading && !trendingLoading && !eventsLoading && !highlightsLoading) {
      setRefreshing(false);
    }
  }, [eventsLoading, featuredLoading, highlightsLoading, refreshing, trendingLoading]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setReloadTick((prev) => prev + 1);
  }, []);

  return (
    <View style={[styles.container, { backgroundColor }]}>
      <ScrollView
        style={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <HeroSection />

        {/* Compose Post Button */}
        <View style={styles.composeSection}>
          <TouchableOpacity
            style={[styles.composeButton, { backgroundColor: brand }]}
            onPress={() => {
              if (token) {
                router.push('/post/create');
                return;
              }
              showInfo('Sign in to create a post.');
              router.push('/(auth)/login');
            }}
          >
            <Ionicons name="pencil" size={20} color="#fff" />
            <Text style={styles.composeButtonText}>Create a Post</Text>
          </TouchableOpacity>
        </View>

        <StatsSection />

        <View style={styles.section}>
          {featuredLoading ? (
            <SectionHeaderSkeleton />
          ) : (
            <SectionHeader
              title="Featured Players"
              subtitle="Top talent this week"
              onViewAll={() => router.push('/players')}
            />
          )}
          <View style={styles.grid}>
            {featuredLoading ? (
              <PlayerGridSkeleton count={4} />
            ) : featuredPlayers.length > 0 ? (
              featuredPlayers.map((player, index) => <PlayerCard key={index} {...player} />)
            ) : (
              renderEmptyMessage('No featured players yet. Check back soon.')
            )}
          </View>
        </View>

        <View style={styles.section}>
          {trendingLoading ? (
            <SectionHeaderSkeleton />
          ) : (
            <SectionHeader
              title="Trending This Week"
              subtitle="Most watched players"
              onViewAll={() => router.push('/players')}
            />
          )}
          <View style={styles.grid}>
            {trendingLoading ? (
              <PlayerGridSkeleton count={4} />
            ) : (
              trendingPlayers.map((player, index) => <TrendingPlayerCard key={index} {...player} />)
            )}
          </View>
        </View>

        <View style={styles.section}>
          {eventsLoading ? (
            <SectionHeaderSkeleton />
          ) : (
            <SectionHeader
              title="Upcoming Events"
              subtitle="Tournaments & trials"
              onViewAll={() => router.push('/events')}
            />
          )}
          <View style={styles.list}>
            {eventsLoading ? (
              <EventListSkeleton count={3} />
            ) : upcomingEvents.length > 0 ? (
              upcomingEvents.map((event, index) => <EventCard key={index} {...event} />)
            ) : (
              renderEmptyMessage('No upcoming events available right now.')
            )}
          </View>
        </View>

        <View style={styles.section}>
          {highlightsLoading ? (
            <SectionHeaderSkeleton />
          ) : (
            <SectionHeader title="Latest Highlights" subtitle="Watch the best performances" />
          )}
          <View style={styles.list}>
            {highlightsLoading ? (
              <HighlightListSkeleton count={2} />
            ) : highlights.length > 0 ? (
              highlights.map((post) => (
                <VideoHighlight key={post.id} post={post} onPress={() => router.push(`/post/${post.id}`)} />
              ))
            ) : (
              renderEmptyMessage('No highlights yet. New content will appear here.')
            )}
          </View>
        </View>

        <View style={styles.section}>
          <CTASection />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  section: {
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  list: {
    gap: 12,
  },
  composeSection: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  composeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 8,
    gap: 8,
  },
  composeButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  emptyMessage: {
    fontSize: 14,
    paddingVertical: 8,
  },
});
