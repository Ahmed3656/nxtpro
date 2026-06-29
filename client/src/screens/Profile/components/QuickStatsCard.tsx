import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PlayerStats } from '@/types';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface QuickStatsCardProps {
  stats: PlayerStats;
}

export function QuickStatsCard({ stats }: QuickStatsCardProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const border = useThemeColor({}, 'border');

  return (
    <View style={[styles.quickStats, { backgroundColor: card }]}>
      <View style={styles.statItem}>
        <Text style={[styles.statValue, { color: cardForeground }]}>{stats.matches_played}</Text>
        <Text style={[styles.statLabel, { color: mutedForeground }]}>Matches</Text>
      </View>

      <View style={[styles.statDivider, { backgroundColor: border }]} />

      <View style={styles.statItem}>
        <Text style={[styles.statValue, { color: cardForeground }]}>{stats.goals}</Text>
        <Text style={[styles.statLabel, { color: mutedForeground }]}>Goals</Text>
      </View>

      <View style={[styles.statDivider, { backgroundColor: border }]} />

      <View style={styles.statItem}>
        <Text style={[styles.statValue, { color: cardForeground }]}>{stats.assists}</Text>
        <Text style={[styles.statLabel, { color: mutedForeground }]}>Assists</Text>
      </View>

      <View style={[styles.statDivider, { backgroundColor: border }]} />

      <View style={styles.statItem}>
        <View style={styles.ratingContainer}>
          <Ionicons name="star" size={18} color="#fbbf24" />
          <Text style={[styles.statValue, { color: cardForeground }]}>
            {stats.avg_rating == null ? '-' : stats.avg_rating.toFixed(1)}
          </Text>
        </View>
        <Text style={[styles.statLabel, { color: mutedForeground }]}>Rating</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  quickStats: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: -20,
    borderRadius: 16,
    padding: 20,
    boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.1)',
    elevation: 4,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    width: 1,
    height: '100%',
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
