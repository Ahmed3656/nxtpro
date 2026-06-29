import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { PlayerFilters, PlayerSortOption, PlayerWithStats } from '@/types';

import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { EmptyState, ErrorState, SearchBarSkeleton } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';
import { api } from '@/lib/api';
import { filterPlayers, sortPlayers } from '@/utils';

import { FiltersPanel, PlayerCard, PlayerSearchBar, SortModal } from './components';

const PAGE_SIZE = 20;

const DEFAULT_FILTERS: PlayerFilters = {
  positions: [],
  minAge: 16,
  maxAge: 30,
  minRating: 0,
  verified: null,
  availabilityStatus: null,
};

type PlayerApiItem = {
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
  total_posts: number;
  total_likes: number;
  total_views: number;
  is_featured: boolean;
  featured_until: string | null;
  profile_completeness: number;
  stats?: PlayerWithStats['stats'][];
  created_at: string;
  updated_at: string;
};

function mapPlayer(p: PlayerApiItem): PlayerWithStats {
  return {
    id: p.id,
    user_id: p.user_id,
    full_name: p.full_name,
    date_of_birth: p.date_of_birth,
    position: p.position ?? 'Unknown',
    secondary_positions: p.secondary_positions ?? [],
    height_cm: p.height_cm ?? 0,
    weight_kg: p.weight_kg ?? 0,
    nationality: p.nationality ?? '',
    city: p.city ?? '',
    country: p.country ?? '',
    bio: p.bio ?? '',
    profile_picture_url: p.profile_picture_url,
    cover_image_url: p.cover_image_url,
    is_verified: p.is_verified,
    basic_verified_at: p.basic_verified_at,
    club_verified_at: p.club_verified_at,
    performance_verified_at: p.performance_verified_at,
    availability_status: p.availability_status ?? 'available',
    club_name: p.club_name,
    preferred_foot: p.preferred_foot ?? 'right',
    ai_score: p.ai_score,
    total_posts: p.total_posts,
    total_likes: p.total_likes,
    total_views: p.total_views,
    is_featured: p.is_featured,
    featured_until: p.featured_until,
    profile_completeness: p.profile_completeness,
    created_at: p.created_at,
    updated_at: p.updated_at,
    stats: p.stats?.[0] ?? {
      id: p.id,
      player_id: p.id,
      matches_played: 0,
      goals: 0,
      assists: 0,
      yellow_cards: 0,
      red_cards: 0,
      clean_sheets: 0,
      avg_rating: p.ai_score > 0 ? Number(Math.min(5, Math.max(0, p.ai_score / 20)).toFixed(1)) : null,
      season_year: new Date().getFullYear(),
      created_at: p.created_at,
      updated_at: p.updated_at,
    },
  };
}

export function PlayersListScreen() {
  const router = useRouter();
  const [players, setPlayers] = useState<PlayerWithStats[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [showSortModal, setShowSortModal] = useState(false);
  const [filters, setFilters] = useState<PlayerFilters>(DEFAULT_FILTERS);
  const [sortBy, setSortBy] = useState<PlayerSortOption>('ai_score_desc');
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const backgroundColor = useThemeColor({}, 'background');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const brand = useThemeColor({}, 'brand');

  const loadPlayersPage = useCallback(async (pageToLoad: number) => {
    const trimmedSearch = searchQuery.trim();
    const serverPosition = filters.positions.length === 1 ? filters.positions[0] : undefined;

    return api.players.list({
      q: trimmedSearch || undefined,
      position: serverPosition,
      availabilityStatus: filters.availabilityStatus ?? undefined,
      page: pageToLoad,
      limit: PAGE_SIZE,
    });
  }, [filters.availabilityStatus, filters.positions, searchQuery]);

  useEffect(() => {
    let isMounted = true;

    const loadInitial = async () => {
      try {
        const response = await loadPlayersPage(1);
        if (!isMounted) return;

        setPlayers((response.data ?? []).map(mapPlayer));
        setPage(response.page ?? 1);
        setTotalPages(response.totalPages ?? 1);
        setFetchError(null);
      } catch (error) {
        if (!isMounted) return;
        const message = error instanceof Error ? error.message : 'Failed to load players';
        setFetchError(message);
        setPlayers([]);
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void loadInitial();

    return () => {
      isMounted = false;
    };
  }, [loadPlayersPage]);

  const hasMore = page < totalPages;

  const loadMorePlayers = useCallback(async () => {
    if (isLoading || isLoadingMore || !hasMore) {
      return;
    }

    setIsLoadingMore(true);
    try {
      const nextPage = page + 1;
      const response = await loadPlayersPage(nextPage);
      const mapped = (response.data ?? []).map(mapPlayer);

      setPlayers((prev) => {
        const existingIds = new Set(prev.map((item) => item.id));
        const uniqueNext = mapped.filter((item) => !existingIds.has(item.id));
        return [...prev, ...uniqueNext];
      });
      setPage(response.page ?? nextPage);
      setTotalPages(response.totalPages ?? totalPages);
    } catch {
      // Keep current page data if load-more fails.
    } finally {
      setIsLoadingMore(false);
    }
  }, [hasMore, isLoading, isLoadingMore, loadPlayersPage, page, totalPages]);

  const filteredAndSortedPlayers = useMemo(() => {
    const filtered = filterPlayers(players, filters);
    return sortPlayers(filtered, sortBy);
  }, [players, filters, sortBy]);

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await loadPlayersPage(1);
      setPlayers((response.data ?? []).map(mapPlayer));
      setPage(response.page ?? 1);
      setTotalPages(response.totalPages ?? 1);
      setFetchError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to refresh players';
      setFetchError(message);
    } finally {
      setRefreshing(false);
    }
  }, [loadPlayersPage]);

  return (
    <View style={[styles.container, { backgroundColor }]}>
      <PlayerSearchBar
        value={searchQuery}
        onChangeText={setSearchQuery}
        showFilters={showFilters}
        onToggleFilters={() => setShowFilters(!showFilters)}
        onSelectPlayer={(playerId) => router.push(`/profile/${playerId}`)}
        players={players}
      />

      {showFilters && <FiltersPanel filters={filters} onFiltersChange={setFilters} onReset={resetFilters} />}

      <View style={styles.resultsHeader}>
        <Text style={[styles.resultsText, { color: mutedForeground }]}>
          {filteredAndSortedPlayers.length} player{filteredAndSortedPlayers.length !== 1 ? 's' : ''} found
        </Text>
        <TouchableOpacity style={styles.sortButton} onPress={() => setShowSortModal(true)} activeOpacity={0.7}>
          <Text style={[styles.sortText, { color: brand }]}>Sort by</Text>
          <Ionicons name="chevron-down" size={16} color={brand} />
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.listSkeletonWrapper}>
          <SearchBarSkeleton count={5} variant="card" cardType="player" />
        </View>
      ) : (
        <FlatList
          data={filteredAndSortedPlayers}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <PlayerCard
              player={item}
              onPress={() => {
                router.push(`/profile/${item.id}`);
              }}
            />
          )}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          onEndReachedThreshold={0.35}
          onEndReached={() => {
            void loadMorePlayers();
          }}
          ListEmptyComponent={
            fetchError ? (
              <ErrorState title="Unable to load players" message={fetchError} compact />
            ) : (
              <EmptyState
                icon="search"
                title="No Players Found"
                message="Try adjusting your filters to see more players"
                compact
              />
            )
          }
          ListFooterComponent={
            isLoadingMore ? (
              <View style={styles.footerSkeleton}>
                <SearchBarSkeleton count={2} variant="card" cardType="player" />
              </View>
            ) : null
          }
        />
      )}

      <SortModal
        visible={showSortModal}
        onClose={() => setShowSortModal(false)}
        currentSort={sortBy}
        onSortChange={setSortBy}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  resultsText: {
    fontSize: 14,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sortText: {
    fontSize: 14,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  listSkeletonWrapper: {
    paddingHorizontal: 16,
  },
  footerSkeleton: {
    marginTop: 8,
    marginBottom: 12,
  },
});
