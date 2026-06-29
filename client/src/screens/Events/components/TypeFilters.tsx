import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { TYPE_CONFIGS } from '@/types';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

import type { EventType, EventTypeConfig } from '@/types';

interface TypeFiltersProps {
  selectedType: EventType | 'all';
  onSelectType: (type: EventType | 'all') => void;
}

export function TypeFilters({ selectedType, onSelectType }: TypeFiltersProps) {
  const brand = useThemeColor({}, 'brand');
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const cardForeground = useThemeColor({}, 'cardForeground');

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollContainer}>
      <TouchableOpacity
        style={[
          styles.container,
          {
            backgroundColor: selectedType === 'all' ? brand : card,
            borderColor: selectedType === 'all' ? brand : border,
          },
        ]}
        onPress={() => onSelectType('all')}
        activeOpacity={0.7}
      >
        <Text style={[styles.text, { color: selectedType === 'all' ? 'white' : cardForeground }]}>All Events</Text>
      </TouchableOpacity>

      {(Object.entries(TYPE_CONFIGS) as [EventType, EventTypeConfig][]).map(([type, config]) => (
        <TouchableOpacity
          key={type}
          style={[
            styles.container,
            {
              backgroundColor: selectedType === type ? config.color : card,
              borderColor: selectedType === type ? config.color : border,
            },
          ]}
          onPress={() => onSelectType(type)}
          activeOpacity={0.7}
        >
          <Ionicons name={config.icon as any} size={16} color={selectedType === type ? 'white' : config.color} />
          <Text style={[styles.text, { color: selectedType === type ? 'white' : cardForeground }]}>{config.label}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
  },
  text: {
    fontSize: 14,
    fontWeight: '500',
  },
  iconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContainer: {
    paddingHorizontal: 16,
    marginBottom: 7,
    gap: 8,
  },
});
