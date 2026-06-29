import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';
import { formatNumber } from '@/utils';

interface TrendingPlayerCardProps {
  name: string;
  position: string;
  views: number;
  likes: number;
  trend: number;
  verified: boolean;
  avatarUrl?: string | null;
}

export function TrendingPlayerCard({
  name,
  position,
  views,
  likes,
  trend,
  verified,
  avatarUrl,
}: TrendingPlayerCardProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const brand = useThemeColor({}, 'brand');
  const success = useThemeColor({}, 'success');
  const border = useThemeColor({}, 'border');

  return (
    <TouchableOpacity style={[styles.container, { backgroundColor: card, borderColor: border }]} activeOpacity={0.8}>
      <View style={styles.header}>
        <View style={[styles.imagePlaceholder, { backgroundColor: mutedForeground }]}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatar} resizeMode="cover" />
          ) : (
            <Ionicons name="person" size={24} color={card} />
          )}
        </View>
        {verified && (
          <View style={[styles.badge, { backgroundColor: brand }]}>
            <Ionicons name="checkmark" size={10} color="white" />
          </View>
        )}
      </View>
      <Text style={[styles.name, { color: cardForeground }]}>{name}</Text>
      <Text style={[styles.position, { color: mutedForeground }]}>{position}</Text>
      <View style={styles.stats}>
        <View style={styles.stat}>
          <Ionicons name="eye-outline" size={14} color={mutedForeground} />
          <Text style={[styles.statText, { color: mutedForeground }]}>{formatNumber(views)}</Text>
        </View>
        <View style={styles.stat}>
          <Ionicons name="heart-outline" size={14} color={mutedForeground} />
          <Text style={[styles.statText, { color: mutedForeground }]}>{formatNumber(likes)}</Text>
        </View>
      </View>
      <View style={[styles.trendBadge, { backgroundColor: success + '20' }]}>
        <Ionicons name="trending-up" size={12} color={success} />
        <Text style={[styles.trendText, { color: success }]}>+{trend}%</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minWidth: '47%',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  header: {
    position: 'relative',
    marginBottom: 12,
  },
  imagePlaceholder: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 8,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  name: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 2,
  },
  position: {
    fontSize: 13,
    marginBottom: 8,
  },
  stats: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 8,
  },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statText: {
    fontSize: 12,
  },
  trendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  trendText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
