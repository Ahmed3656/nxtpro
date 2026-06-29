import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

interface ScheduleItem {
  day: string;
  events: string;
}

interface EventScheduleProps {
  schedule: ScheduleItem[];
}

export function EventSchedule({ schedule }: EventScheduleProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const brand = useThemeColor({}, 'brand');
  const border = useThemeColor({}, 'border');

  return (
    <View style={[styles.section, { backgroundColor: card, borderColor: border }]}>
      <Text style={[styles.sectionTitle, { color: cardForeground }]}>Schedule</Text>
      <View style={styles.scheduleList}>
        {schedule.map((item, index) => (
          <View key={index} style={styles.scheduleItem}>
            <View style={[styles.scheduleDot, { backgroundColor: brand }]} />
            <View style={styles.scheduleContent}>
              <Text style={[styles.scheduleDay, { color: cardForeground }]}>{item.day}</Text>
              <Text style={[styles.scheduleEvents, { color: mutedForeground }]}>{item.events}</Text>
            </View>
          </View>
        ))}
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
  scheduleList: {
    gap: 16,
  },
  scheduleItem: {
    flexDirection: 'row',
    gap: 12,
  },
  scheduleDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
  },
  scheduleContent: {
    flex: 1,
  },
  scheduleDay: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 4,
  },
  scheduleEvents: {
    fontSize: 14,
  },
});
