import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { useRouter } from 'expo-router';

import { EmptyState, ErrorState } from '@/components';
import { useAuth } from '@/contexts/AuthContext';
import { useThemeColor } from '@/hooks/useThemeColor';
import { api } from '@/lib';
import { filterEvents, sortEvents } from '@/utils';

import { EventCard, EventSearchBar, EventsListSkeleton, ResultsHeader, SortModal, TypeFilters } from './components';

import type { Event, EventType } from '@/types';

export function EventsListScreen() {
  const router = useRouter();
  const { token, isLoading: isAuthLoading } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<EventType | 'all'>('all');
  const [sortModalVisible, setSortModalVisible] = useState(false);
  const [selectedSort, setSelectedSort] = useState('date-asc');
  const [events, setEvents] = useState<Event[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const backgroundColor = useThemeColor({}, 'background');

  const filteredAndSortedEvents = useMemo(() => {
    const filtered = filterEvents(events, selectedType);
    return sortEvents(filtered, selectedSort);
  }, [events, selectedType, selectedSort]);

  const loadEvents = useCallback(async (showFullLoading = true) => {
    if (isAuthLoading) return;

    setError(null);
    if (showFullLoading) setIsLoading(true);

    try {
      const response = await api.events.list({
        status: 'approved',
        eventType: selectedType === 'all' ? undefined : selectedType,
        search: searchQuery.trim() || undefined,
        limit: 50,
        token: token ?? undefined,
      });

      setEvents(response.data);
      setTotal(response.total ?? response.data.length);
    } catch (err) {
      setEvents([]);
      setTotal(0);
      setError(err instanceof Error ? err.message : 'Failed to load events.');
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [isAuthLoading, searchQuery, selectedType, token]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      void loadEvents();
    }, searchQuery ? 300 : 0);

    return () => clearTimeout(timeout);
  }, [loadEvents, searchQuery]);

  const onRefresh = () => {
    setRefreshing(true);
    void loadEvents(false);
  };

  const renderState = () => {
    if (isLoading) {
      return <EventsListSkeleton />;
    }

    if (error) {
      return (
        <ErrorState title="Events Unavailable" message={error} actionLabel="Try Again" onAction={() => loadEvents()} />
      );
    }

    if (filteredAndSortedEvents.length === 0) {
      return (
        <EmptyState
          icon="calendar-outline"
          title="No Events Found"
          message="Try adjusting your filters to see more events"
        />
      );
    }

    return null;
  };

  const stateContent = renderState();

  return (
    <View style={[styles.container, { backgroundColor }]}>
      <EventSearchBar
        value={searchQuery}
        onChangeText={setSearchQuery}
        onClear={() => setSearchQuery('')}
        events={events}
        onSelectEvent={(eventId) => router.push(`/events/${eventId}`)}
      />

      <View>
        <TypeFilters selectedType={selectedType} onSelectType={setSelectedType} />
        <ResultsHeader count={total ?? filteredAndSortedEvents.length} onSortPress={() => setSortModalVisible(true)} />
      </View>

      {stateContent ? (
        <ScrollView
          style={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {stateContent}
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {filteredAndSortedEvents.map((event) => (
            <EventCard key={event.id} event={event} onPress={() => router.push(`/events/${event.id}`)} />
          ))}
        </ScrollView>
      )}

      <SortModal
        visible={sortModalVisible}
        onClose={() => setSortModalVisible(false)}
        selectedSort={selectedSort}
        onSelectSort={setSelectedSort}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  list: {
    paddingHorizontal: 16,
  },
});
