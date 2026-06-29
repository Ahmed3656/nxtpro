import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface EventQuickInfoProps {
  participants: number;
  maxParticipants: number;
  entryFee: string;
  deadline: string;
}

export function EventQuickInfo({ participants, maxParticipants, entryFee, deadline }: EventQuickInfoProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const brand = useThemeColor({}, 'brand');
  const border = useThemeColor({}, 'border');

  return (
    <View style={styles.container}>
      <View style={[styles.infoCard, { backgroundColor: card, borderColor: border }]}>
        <Ionicons name="people" size={24} color={brand} />
        <Text style={[styles.infoValue, { color: cardForeground }]}>
          {maxParticipants > 0 ? `${participants}/${maxParticipants}` : participants}
        </Text>
        <Text style={[styles.infoLabel, { color: mutedForeground }]}>Registered</Text>
      </View>

      <View style={[styles.infoCard, { backgroundColor: card, borderColor: border }]}>
        <Ionicons name="cash" size={24} color={brand} />
        <Text style={[styles.infoValue, { color: cardForeground }]}>{entryFee}</Text>
        <Text style={[styles.infoLabel, { color: mutedForeground }]}>Entry Fee</Text>
      </View>

      <View style={[styles.infoCard, { backgroundColor: card, borderColor: border }]}>
        <Ionicons name="time" size={24} color={brand} />
        <Text style={[styles.infoValue, { color: cardForeground }]}>{deadline}</Text>
        <Text style={[styles.infoLabel, { color: mutedForeground }]}>Deadline</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginTop: -20,
    gap: 12,
  },
  infoCard: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
    elevation: 2,
  },
  infoValue: {
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 8,
    marginBottom: 4,
  },
  infoLabel: {
    fontSize: 12,
    textAlign: 'center',
  },
});
