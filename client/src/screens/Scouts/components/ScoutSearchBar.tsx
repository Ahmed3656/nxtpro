import React, { useMemo } from 'react';
import { TouchableOpacity } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { SearchBar } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';

interface ScoutSource {
  id: string;
  name: string;
  avatarUrl?: string | null;
  organization: string;
  location: string;
  specialization: string[];
  playersDiscovered: number;
  successRate: number;
  verified: boolean;
}

interface ScoutSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  scouts: ScoutSource[];
  filtersActive: boolean;
  onOpenFilters: () => void;
  onSelectScout: (scoutId: string) => void;
}

export function ScoutSearchBar({
  value,
  onChangeText,
  scouts,
  filtersActive,
  onOpenFilters,
  onSelectScout,
}: ScoutSearchBarProps) {
  const brand = useThemeColor({}, 'brand');
  const border = useThemeColor({}, 'border');
  const card = useThemeColor({}, 'card');

  const rightAction = (
    <TouchableOpacity
      style={{
        width: 50,
        height: 50,
        borderRadius: 14,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: filtersActive ? brand : card,
        borderColor: filtersActive ? brand : border,
      }}
      onPress={onOpenFilters}
      activeOpacity={0.7}
    >
      <Ionicons name="options" size={20} color={filtersActive ? 'white' : brand} />
    </TouchableOpacity>
  );

  const searchConfig = useMemo(
    () => ({
      searchFn: async (query: string) => {
        const q = query.toLowerCase();
        return scouts
          .map((scout) => ({
            id: scout.id,
            title: scout.name,
            subtitle: scout.organization,
            meta: scout.location,
            avatarUrl: scout.avatarUrl,
          }))
          .filter((item) => {
            const title = item.title.toLowerCase();
            const subtitle = (item.subtitle ?? '').toLowerCase();
            const meta = (item.meta ?? '').toLowerCase();

            return title.includes(q) || subtitle.includes(q) || meta.includes(q);
          });
      },
      onSelectResult: (item: { id: string | number; title: string }) => {
        onSelectScout(String(item.id));
      },
      emptyMessage: 'No scouts found',
      errorMessage: 'Failed to search scouts',
    }),
    [onSelectScout, scouts],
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
      placeholder="Search scouts, clubs, or locations..."
      onClear={() => onChangeText('')}
      rightAction={rightAction}
      searchConfig={searchConfig}
      skeletonConfig={skeletonConfig}
    />
  );
}
