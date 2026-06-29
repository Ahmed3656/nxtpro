import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

import type { PlayerProfile } from '@/types';

interface BioSectionProps {
  player: PlayerProfile;
  isOwnProfile?: boolean;
  onEdit?: () => void;
}

export function BioSection({ player, isOwnProfile = false, onEdit }: BioSectionProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const border = useThemeColor({}, 'border');

  return (
    <View style={[styles.section, { backgroundColor: card, borderColor: border }]}>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: cardForeground }]}>About</Text>
        {isOwnProfile ? (
          <TouchableOpacity onPress={onEdit} activeOpacity={0.75}>
            <Text style={[styles.editText, { color: cardForeground }]}>{player.bio?.trim() ? 'Edit' : 'Add'}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <Text style={[styles.bioText, { color: mutedForeground }]}>
        {player.bio?.trim() || (isOwnProfile ? 'Add a bio so scouts know your story.' : 'No bio provided.')}
      </Text>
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
  bioText: {
    fontSize: 15,
    lineHeight: 22,
  },
});
