import React, { useMemo } from 'react';

import { SearchBar } from '@/components';

import type { Event } from '@/types';

interface EventSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  onClear: () => void;
  placeholder?: string;
  events: Event[];
  onSelectEvent?: (eventId: string) => void;
}

export function EventSearchBar({
  value,
  onChangeText,
  onClear,
  placeholder = 'Search events...',
  events,
  onSelectEvent,
}: EventSearchBarProps) {
  const searchConfig = useMemo(
    () => ({
      searchFn: async (query: string) => {
        // TODO: Replace with API call
        // const response = await fetch();
        // return response.json();

        const q = query.toLowerCase();
        return events
          .filter((event) => {
            const title = event.title.toLowerCase();
            const venueName = (event.venue?.name ?? '').toLowerCase();
            const city = (event.venue?.city ?? '').toLowerCase();
            const country = (event.venue?.country ?? '').toLowerCase();

            return title.includes(q) || venueName.includes(q) || city.includes(q) || country.includes(q);
          })
          .map((event) => ({
            id: event.id,
            title: event.title,
            subtitle: [event.venue?.name, event.venue?.city].filter(Boolean).join(', ') || 'Venue TBA',
            meta: event.start_date,
          }));
      },
      onSelectResult: (item: { id: string | number; title: string }) => {
        onSelectEvent?.(String(item.id));
      },
      emptyMessage: 'No events found',
      errorMessage: 'Failed to search events',
    }),
    [events, onSelectEvent],
  );

  const skeletonConfig = useMemo(
    () => ({
      count: 5,
      showAvatar: true,
      lines: 3 as const,
    }),
    [],
  );

  return (
    <SearchBar
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      onClear={onClear}
      searchConfig={searchConfig}
      skeletonConfig={skeletonConfig}
    />
  );
}
