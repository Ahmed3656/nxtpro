import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { useRouter } from 'expo-router';

import { EmptyState, ErrorState, SearchBarSkeleton } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';
import { api } from '@/lib/api';

import { FilterBar, FilterModal, ScoutCard, ScoutSearchBar } from './components';
import { FilterType } from './types';

const PAGE_SIZE = 20;

interface Scout {
  id: string;
  name: string;
  avatarUrl: string | null;
  organization: string;
  location: string;
  specialization: string[];
  playersDiscovered: number;
  successRate: number;
  verified: boolean;
}

type ScoutApiItem = {
  id: string;
  user_id: string;
  full_name: string;
  organization: string;
  scouting_positions: string[];
  countries_covered: string[];
  total_notes?: number;
  profile_picture_url: string | null;
  verification_status: 'pending' | 'verified' | 'rejected';
};

function mapScout(scout: ScoutApiItem): Scout {
  const countries = scout.countries_covered?.join(', ');
  return {
    id: scout.id || scout.user_id,
    name: scout.full_name,
    avatarUrl: scout.profile_picture_url ?? null,
    organization: scout.organization,
    location: countries && countries.length > 0 ? countries : 'Unknown location',
    specialization: scout.scouting_positions?.length
      ? scout.scouting_positions.map((value) => String(value).replace(/[{}]/g, '').trim())
      : ['General scouting'],
    playersDiscovered: scout.total_notes ?? 0,
    successRate: 0,
    verified: scout.verification_status === 'verified',
  };
}

export function ScoutsListScreen() {
  const router = useRouter();
  const backgroundColor = useThemeColor({}, 'background');
  const mutedForeground = useThemeColor({}, 'mutedForeground');

  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [scoutsData, setScoutsData] = useState<Scout[]>([]);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadScoutsPage = useCallback(async (pageToLoad: number) => {
    const trimmedSearch = searchQuery.trim();
    return api.scouts.list({ q: trimmedSearch || undefined, page: pageToLoad, limit: PAGE_SIZE });
  }, [searchQuery]);

  useEffect(() => {
    let mounted = true;

    const loadInitial = async () => {
      try {
        const response = await loadScoutsPage(1);
        if (!mounted) return;

        const mapped = (response.data ?? []).map(mapScout);
        setScoutsData(mapped);
        setPage(response.page ?? 1);
        setTotalPages(response.totalPages ?? 1);
        setFetchError(null);
      } catch (error) {
        if (!mounted) return;
        const message = error instanceof Error ? error.message : 'Failed to load scouts';
        setFetchError(message);
        setScoutsData([]);
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    };

    void loadInitial();

    return () => {
      mounted = false;
    };
  }, [loadScoutsPage]);

  const hasMore = page < totalPages;

  const loadMoreScouts = useCallback(async () => {
    if (isLoading || isLoadingMore || !hasMore) {
      return;
    }

    setIsLoadingMore(true);
    try {
      const nextPage = page + 1;
      const response = await loadScoutsPage(nextPage);
      const mapped = (response.data ?? []).map(mapScout);

      setScoutsData((prev) => {
        const existingIds = new Set(prev.map((item) => item.id));
        const uniqueNext = mapped.filter((item) => !existingIds.has(item.id));
        return [...prev, ...uniqueNext];
      });
      setPage(response.page ?? nextPage);
      setTotalPages(response.totalPages ?? totalPages);
    } catch {
      // Keep current list if load-more fails.
    } finally {
      setIsLoadingMore(false);
    }
  }, [hasMore, isLoading, isLoadingMore, loadScoutsPage, page, totalPages]);

  const filteredScouts = useMemo(() => {
    switch (activeFilter) {
      case 'verified':
        return scoutsData.filter((scout) => scout.verified);
      case 'topRated':
      case 'nearMe':
        return [];
      default:
        return scoutsData;
    }
  }, [activeFilter, scoutsData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await loadScoutsPage(1);
      const mapped = (response.data ?? []).map(mapScout);
      setScoutsData(mapped);
      setPage(response.page ?? 1);
      setTotalPages(response.totalPages ?? 1);
      setFetchError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to refresh scouts';
      setFetchError(message);
    } finally {
      setRefreshing(false);
    }
  }, [loadScoutsPage]);

  return (
    <View style={[styles.container, { backgroundColor }]}>
      <ScoutSearchBar
        value={searchQuery}
        onChangeText={setSearchQuery}
        scouts={filteredScouts}
        filtersActive={activeFilter !== 'all'}
        onOpenFilters={() => setFilterModalVisible(true)}
        onSelectScout={(scoutId) => router.push(`/scout/${scoutId}`)}
      />
      <FilterBar activeFilter={activeFilter} onFilterChange={setActiveFilter} />

      <FilterModal
        visible={filterModalVisible}
        activeFilter={activeFilter}
        onClose={() => setFilterModalVisible(false)}
        onFilterSelect={setActiveFilter}
      />

      <View style={styles.resultsHeader}>
        <Text style={[styles.resultsText, { color: mutedForeground }]}>
          {filteredScouts.length} scout{filteredScouts.length !== 1 ? 's' : ''} found
        </Text>
      </View>

      {isLoading ? (
        <View style={styles.listSkeletonWrapper}>
          <SearchBarSkeleton count={4} variant="card" cardType="scout" />
        </View>
      ) : (
        <FlatList
          data={filteredScouts}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <ScoutCard scout={item} />}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          onEndReachedThreshold={0.35}
          onEndReached={() => {
            void loadMoreScouts();
          }}
          ListEmptyComponent={
            fetchError ? (
              <ErrorState title="Unable to load scouts" message={fetchError} compact />
            ) : (
              <EmptyState
                icon="people-outline"
                title="No Scouts Found"
                message="Try adjusting your filters to see more scouts"
                compact
              />
            )
          }
          ListFooterComponent={
            isLoadingMore ? (
              <View style={styles.footerSkeleton}>
                <SearchBarSkeleton count={2} variant="card" cardType="scout" />
              </View>
            ) : null
          }
        />
      )}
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
  listSkeletonWrapper: {
    paddingHorizontal: 16,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 20,
    gap: 16,
  },
  footerSkeleton: {
    marginTop: 8,
    marginBottom: 12,
  },
});
