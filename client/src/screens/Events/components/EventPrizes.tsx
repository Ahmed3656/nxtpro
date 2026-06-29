import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface EventPrizesProps {
  prizes: string[];
}

export function EventPrizes({ prizes }: EventPrizesProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const border = useThemeColor({}, 'border');

  return (
    <View style={[styles.section, { backgroundColor: card, borderColor: border }]}>
      <Text style={[styles.sectionTitle, { color: cardForeground }]}>Prizes</Text>
      {prizes.map((prize, index) => (
        <View key={index} style={styles.prizeItem}>
          <Ionicons name="trophy" size={20} color="#fbbf24" />
          <Text style={[styles.prizeText, { color: cardForeground }]}>{prize}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  prizeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  prizeText: {
    flex: 1,
    fontSize: 15,
  },
});
