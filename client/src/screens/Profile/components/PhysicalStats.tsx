import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

import type { PlayerProfile } from '@/types';

interface PhysicalStatsProps {
  player: PlayerProfile;
  isOwnProfile?: boolean;
  onEdit?: () => void;
}

const calculateAge = (dateOfBirth: string): number | null => {
  if (!dateOfBirth) {
    return null;
  }

  const today = new Date();
  const birthDate = new Date(dateOfBirth);
  if (Number.isNaN(birthDate.getTime())) {
    return null;
  }

  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  return age;
};

export function PhysicalStats({ player, isOwnProfile = false, onEdit }: PhysicalStatsProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const border = useThemeColor({}, 'border');

  const age = calculateAge(player.date_of_birth);
  const preferredFoot = player.preferred_foot
    ? `${player.preferred_foot.charAt(0).toUpperCase()}${player.preferred_foot.slice(1)}`
    : '--';

  return (
    <View style={[styles.section, { backgroundColor: card, borderColor: border }]}>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: cardForeground }]}>Physical Stats</Text>
        {isOwnProfile ? (
          <TouchableOpacity onPress={onEdit} activeOpacity={0.75}>
            <Text style={[styles.editText, { color: cardForeground }]}>Edit</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <View style={styles.physicalStats}>
        <View style={styles.physicalStat}>
          <Text style={[styles.physicalLabel, { color: mutedForeground }]}>Age</Text>
          <Text style={[styles.physicalValue, { color: cardForeground }]}>{age != null ? `${age} years` : '--'}</Text>
        </View>
        <View style={styles.physicalStat}>
          <Text style={[styles.physicalLabel, { color: mutedForeground }]}>Height</Text>
          <Text style={[styles.physicalValue, { color: cardForeground }]}>{player.height_cm} cm</Text>
        </View>
        <View style={styles.physicalStat}>
          <Text style={[styles.physicalLabel, { color: mutedForeground }]}>Weight</Text>
          <Text style={[styles.physicalValue, { color: cardForeground }]}>{player.weight_kg} kg</Text>
        </View>
      </View>
      <View style={styles.physicalStats}>
        <View style={styles.physicalStat}>
          <Text style={[styles.physicalLabel, { color: mutedForeground }]}>Foot</Text>
          <Text style={[styles.physicalValue, { color: cardForeground }]}>{preferredFoot}</Text>
        </View>
        <View style={styles.physicalStat}>
          <Text style={[styles.physicalLabel, { color: mutedForeground }]}>Nationality</Text>
          <Text style={[styles.physicalValue, { color: cardForeground }]}>{player.nationality}</Text>
        </View>
        <View style={styles.physicalStat}>
          <Text style={[styles.physicalLabel, { color: mutedForeground }]}>AI Score</Text>
          <Text style={[styles.physicalValue, { color: cardForeground }]}>{player.ai_score.toFixed(1)}</Text>
        </View>
      </View>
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
  physicalStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 12,
  },
  physicalStat: {
    alignItems: 'center',
  },
  physicalLabel: {
    fontSize: 14,
    marginBottom: 4,
  },
  physicalValue: {
    fontSize: 16,
    fontWeight: '600',
  },
});
