import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface EventDetailsCardProps {
  startDate: string;
  endDate: string;
  time: string;
  location: string;
  address: string;
}

export function EventDetailsCard({ startDate, endDate, time, location, address }: EventDetailsCardProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const border = useThemeColor({}, 'border');

  return (
    <View style={[styles.section, { backgroundColor: card, borderColor: border }]}>
      <Text style={[styles.sectionTitle, { color: cardForeground }]}>Event Details</Text>
      <View style={styles.detailsList}>
        <View style={styles.detailItem}>
          <Ionicons name="calendar-outline" size={20} color={mutedForeground} />
          <View style={styles.detailContent}>
            <Text style={[styles.detailLabel, { color: mutedForeground }]}>Dates</Text>
            <Text style={[styles.detailValue, { color: cardForeground }]}>
              {startDate} - {endDate}
            </Text>
          </View>
        </View>

        <View style={styles.detailItem}>
          <Ionicons name="time-outline" size={20} color={mutedForeground} />
          <View style={styles.detailContent}>
            <Text style={[styles.detailLabel, { color: mutedForeground }]}>Time</Text>
            <Text style={[styles.detailValue, { color: cardForeground }]}>{time}</Text>
          </View>
        </View>

        <View style={styles.detailItem}>
          <Ionicons name="location-outline" size={20} color={mutedForeground} />
          <View style={styles.detailContent}>
            <Text style={[styles.detailLabel, { color: mutedForeground }]}>Venue</Text>
            <Text style={[styles.detailValue, { color: cardForeground }]}>{location}</Text>
            <Text style={[styles.detailSubtext, { color: mutedForeground }]}>{address}</Text>
          </View>
        </View>
      </View>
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
  detailsList: {
    gap: 16,
  },
  detailItem: {
    flexDirection: 'row',
    gap: 12,
  },
  detailContent: {
    flex: 1,
  },
  detailLabel: {
    fontSize: 13,
    marginBottom: 4,
  },
  detailValue: {
    fontSize: 15,
    fontWeight: '600',
  },
  detailSubtext: {
    fontSize: 13,
    marginTop: 2,
  },
});
