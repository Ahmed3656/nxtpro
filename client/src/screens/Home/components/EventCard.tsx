import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface EventCardProps {
  title: string;
  date: string;
  location: string;
  type: 'tournament' | 'trial' | 'workshop';
  participants: number;
}

export function EventCard({ title, date, location, type, participants }: EventCardProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const brand = useThemeColor({}, 'brand');
  const border = useThemeColor({}, 'border');

  const typeColors = {
    tournament: brand,
    trial: '#f59e0b',
    workshop: '#8b5cf6',
  };

  const typeIcons = {
    tournament: 'trophy',
    trial: 'clipboard',
    workshop: 'school',
  };

  return (
    <TouchableOpacity style={[styles.container, { backgroundColor: card, borderColor: border }]} activeOpacity={0.8}>
      <View style={[styles.icon, { backgroundColor: typeColors[type] + '20' }]}>
        <Ionicons name={typeIcons[type] as any} size={24} color={typeColors[type]} />
      </View>
      <View style={styles.content}>
        <Text style={[styles.title, { color: cardForeground }]}>{title}</Text>
        <View style={styles.meta}>
          <View style={styles.metaRow}>
            <Ionicons name="calendar-outline" size={14} color={mutedForeground} />
            <Text style={[styles.metaText, { color: mutedForeground }]}>{date}</Text>
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={14} color={mutedForeground} />
            <Text style={[styles.metaText, { color: mutedForeground }]}>{location}</Text>
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="people-outline" size={14} color={mutedForeground} />
            <Text style={[styles.metaText, { color: mutedForeground }]}>{participants} participants</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    gap: 16,
  },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  meta: {
    gap: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 13,
  },
});
