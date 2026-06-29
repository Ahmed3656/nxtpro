import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';
import { formatNumber } from '@/utils';

interface ResultsHeaderProps {
  count: number;
  onSortPress?: () => void;
}

export function ResultsHeader({ count, onSortPress }: ResultsHeaderProps) {
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const brand = useThemeColor({}, 'brand');

  return (
    <View style={styles.container}>
      <Text style={[styles.resultsText, { color: mutedForeground }]}>{formatNumber(count)} events found</Text>
      <TouchableOpacity style={styles.sortButton} onPress={onSortPress} activeOpacity={0.7}>
        <Text style={[styles.sortText, { color: brand }]}>Sort by</Text>
        <Ionicons name="chevron-down" size={16} color={brand} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 5,
    paddingBottom: 12,
  },
  resultsText: {
    fontSize: 14,
    flex: 1,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 8,
  },
  sortText: {
    fontSize: 14,
    fontWeight: '600',
    maxWidth: 160,
  },
});
