import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface EventRequirementsProps {
  requirements: string[];
}

export function EventRequirements({ requirements }: EventRequirementsProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const brand = useThemeColor({}, 'brand');
  const border = useThemeColor({}, 'border');

  return (
    <View style={[styles.section, { backgroundColor: card, borderColor: border }]}>
      <Text style={[styles.sectionTitle, { color: cardForeground }]}>Requirements</Text>
      {requirements.map((requirement, index) => (
        <View key={index} style={styles.requirementItem}>
          <View style={[styles.checkmark, { backgroundColor: brand + '20' }]}>
            <Ionicons name="checkmark" size={14} color={brand} />
          </View>
          <Text style={[styles.requirementText, { color: mutedForeground }]}>{requirement}</Text>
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
  requirementItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 12,
  },
  checkmark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
  },
  requirementText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
});
