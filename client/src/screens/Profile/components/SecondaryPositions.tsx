import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

import type { PlayerProfile } from '@/types';

interface SecondaryPositionsProps {
  player: PlayerProfile;
  isOwnProfile?: boolean;
  onEdit?: () => void;
}

export function SecondaryPositions({ player, isOwnProfile = false, onEdit }: SecondaryPositionsProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');

  if (player.secondary_positions.length === 0 && !isOwnProfile) {
    return null;
  }

  return (
    <View style={[styles.section, { backgroundColor: card, borderColor: border }]}>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: cardForeground }]}>Secondary Positions</Text>
        {isOwnProfile ? (
          <TouchableOpacity onPress={onEdit} activeOpacity={0.75}>
            <Text style={[styles.editText, { color: cardForeground }]}>
              {player.secondary_positions.length > 0 ? 'Edit' : 'Add'}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {player.secondary_positions.length > 0 ? (
        <View style={styles.positionsContainer}>
          {player.secondary_positions.map((position, index) => (
            <View key={index} style={[styles.positionBadge, { backgroundColor: brand }]}>
              <Text style={styles.positionText}>{position}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={[styles.emptyText, { color: cardForeground }]}>Add positions you can cover.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  editText: {
    fontSize: 13,
    fontWeight: '800',
  },
  positionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  positionBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  positionText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 20,
  },
});
