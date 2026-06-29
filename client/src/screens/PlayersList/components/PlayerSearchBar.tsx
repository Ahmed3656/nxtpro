import React, { useMemo } from 'react';
import { TouchableOpacity } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { SearchBar } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';

import type { PlayerWithStats } from '@/types';

interface PlayerSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  showFilters: boolean;
  onToggleFilters: () => void;
  onSelectPlayer: (playerId: string) => void;
  players: PlayerWithStats[];
}

export function PlayerSearchBar({
  value,
  onChangeText,
  showFilters,
  onToggleFilters,
  onSelectPlayer,
  players,
}: PlayerSearchBarProps) {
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
        backgroundColor: showFilters ? brand : card,
        borderColor: showFilters ? brand : border,
      }}
      onPress={onToggleFilters}
      activeOpacity={0.7}
    >
      <Ionicons name="options" size={20} color={showFilters ? 'white' : brand} />
    </TouchableOpacity>
  );

  const searchConfig = useMemo(
    () => ({
      searchFn: async (query: string) => {
        const q = query.toLowerCase();
        return players
          .filter((player) => {
            const name = player.full_name.toLowerCase();
            const position = player.position.toLowerCase();
            const city = player.city.toLowerCase();
            const club = (player.club_name ?? '').toLowerCase();

            return name.includes(q) || position.includes(q) || city.includes(q) || club.includes(q);
          })
          .map((player) => ({
            id: player.id,
            title: player.full_name,
            subtitle: player.position,
            meta: player.club_name ?? player.country ?? '',
            avatarUrl: player.profile_picture_url,
          }));
      },
      onSelectResult: (item: { id: string | number; title: string }) => {
        onSelectPlayer(String(item.id));
      },
      emptyMessage: 'No players found',
      errorMessage: 'Failed to search players',
    }),
    [onSelectPlayer, players],
  );

  const skeletonConfig = useMemo(
    () => ({
      count: 6,
      showAvatar: true,
      lines: 3 as const,
    }),
    [],
  );

  return (
    <SearchBar
      value={value}
      onChangeText={onChangeText}
      placeholder="Search players..."
      onClear={() => onChangeText('')}
      rightAction={rightAction}
      searchConfig={searchConfig}
      skeletonConfig={skeletonConfig}
    />
  );
}
