import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

import type { Achievement } from '@/types';

interface AchievementsSectionProps {
  achievements: Achievement[];
  isOwnProfile?: boolean;
  onAdd?: () => void;
  onEdit?: (achievement: Achievement) => void;
  onDelete?: (achievement: Achievement) => void;
}

export function AchievementsSection({
  achievements,
  isOwnProfile = false,
  onAdd,
  onEdit,
  onDelete,
}: AchievementsSectionProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');

  if (achievements.length === 0 && !isOwnProfile) {
    return null;
  }

  return (
    <View style={[styles.section, { backgroundColor: card, borderColor: border }]}>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: cardForeground }]}>Achievements</Text>
        {isOwnProfile ? (
          <TouchableOpacity onPress={onAdd} activeOpacity={0.75}>
            <Text style={[styles.editText, { color: cardForeground }]}>Add</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {achievements.length === 0 ? (
        <Text style={[styles.emptyText, { color: mutedForeground }]}>Add awards, honors, or tournament milestones.</Text>
      ) : (
        achievements.map((achievement) => (
          <View key={achievement.id} style={styles.achievementItem}>
            <Ionicons name="trophy" size={20} color={brand} />
            <View style={styles.achievementContent}>
              <Text style={[styles.achievementTitle, { color: cardForeground }]}>{achievement.title}</Text>
              <Text style={[styles.achievementMeta, { color: mutedForeground }]}>
                {achievement.year} - {achievement.competition_level}
                {achievement.verified ? ' - Verified' : ''}
              </Text>
            </View>
            {isOwnProfile ? (
              <View style={styles.itemActions}>
                <TouchableOpacity onPress={() => onEdit?.(achievement)} activeOpacity={0.75}>
                  <Text style={[styles.itemActionText, { color: brand }]}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => onDelete?.(achievement)} activeOpacity={0.75}>
                  <Text style={[styles.itemActionText, { color: mutedForeground }]}>Delete</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        ))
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
  achievementItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 12,
  },
  achievementContent: {
    flex: 1,
  },
  achievementTitle: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 2,
  },
  achievementMeta: {
    fontSize: 13,
  },
  itemActions: {
    alignItems: 'flex-end',
    gap: 8,
  },
  itemActionText: {
    fontSize: 12,
    fontWeight: '800',
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 20,
  },
});
