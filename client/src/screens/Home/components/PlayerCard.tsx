import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface PlayerCardProps {
  name: string;
  position: string;
  age: number;
  location: string;
  rating: number;
  verified: boolean;
}

export function PlayerCard({ name, position, age, location, rating, verified }: PlayerCardProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const brand = useThemeColor({}, 'brand');
  const border = useThemeColor({}, 'border');

  return (
    <TouchableOpacity style={[styles.container, { backgroundColor: card, borderColor: border }]} activeOpacity={0.8}>
      <View style={styles.imageContainer}>
        <View style={[styles.imagePlaceholder, { backgroundColor: mutedForeground }]}>
          <Ionicons name="person" size={32} color={card} />
        </View>
        {verified && (
          <View style={[styles.badge, { backgroundColor: brand }]}>
            <Ionicons name="checkmark" size={12} color="white" />
          </View>
        )}
      </View>
      <View style={styles.info}>
        <Text style={[styles.name, { color: cardForeground }]}>{name}</Text>
        <Text style={[styles.position, { color: mutedForeground }]}>{position}</Text>
        <View style={styles.meta}>
          <Text style={[styles.metaText, { color: mutedForeground }]}>
            {age} yrs • {location}
          </Text>
        </View>
        <View style={styles.rating}>
          <Ionicons name="star" size={14} color="#fbbf24" />
          <Text style={[styles.ratingText, { color: cardForeground }]}>{rating}</Text>
        </View>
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
  imageContainer: {
    position: 'relative',
    marginBottom: 12,
  },
  imagePlaceholder: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  info: {
    gap: 4,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
  },
  position: {
    fontSize: 14,
  },
  meta: {
    marginTop: 4,
  },
  metaText: {
    fontSize: 12,
  },
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  ratingText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
