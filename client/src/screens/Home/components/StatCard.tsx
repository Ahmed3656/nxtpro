import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface StatCardProps {
  icon: string;
  value: string;
  label: string;
  trend: string;
}

export function StatCard({ icon, value, label, trend }: StatCardProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const success = useThemeColor({}, 'success');
  const border = useThemeColor({}, 'border');

  return (
    <View style={[styles.container, { backgroundColor: card, borderColor: border }]}>
      <Ionicons name={icon as any} size={24} color={cardForeground} />
      <Text style={[styles.value, { color: cardForeground }]}>{value}</Text>
      <Text style={[styles.label, { color: mutedForeground }]}>{label}</Text>
      <Text style={[styles.trend, { color: success }]}>{trend}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minWidth: '47%',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  value: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  label: {
    fontSize: 14,
  },
  trend: {
    fontSize: 12,
    fontWeight: '600',
  },
});
