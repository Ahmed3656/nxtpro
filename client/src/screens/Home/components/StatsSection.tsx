import React from 'react';
import { StyleSheet, View } from 'react-native';

import { StatCard } from './StatCard';

const stats = [
  { icon: 'people' as const, value: '10K+', label: 'Active Players', trend: '+12%' },
  { icon: 'locate' as const, value: '500+', label: 'Scouts & Clubs', trend: '+8%' },
  { icon: 'trophy' as const, value: '1.2K+', label: 'Success Stories', trend: '+15%' },
  { icon: 'trending-up' as const, value: '95%', label: 'Match Rate', trend: '+3%' },
];

export function StatsSection() {
  return (
    <View style={styles.container}>
      <View style={styles.grid}>
        {stats.map((stat, index) => (
          <StatCard key={index} {...stat} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
});
