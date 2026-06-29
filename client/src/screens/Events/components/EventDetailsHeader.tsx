import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { EventTypeConfig } from '@/types';

import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

interface EventDetailsHeaderProps {
  title: string;
  date: string;
  location: string;
  typeConfig: EventTypeConfig;
  backgroundColor: string;
}

export function EventDetailsHeader({ title, date, location, typeConfig, backgroundColor }: EventDetailsHeaderProps) {
  return (
    <LinearGradient colors={[typeConfig.color, backgroundColor]} style={styles.header}>
      <View style={styles.typeBadge}>
        <Ionicons name={typeConfig.icon as any} size={20} color="white" />
        <Text style={styles.typeText}>{typeConfig.label.toUpperCase()}</Text>
      </View>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.headerInfo}>
        <View style={styles.headerItem}>
          <Ionicons name="calendar" size={16} color="rgba(255,255,255,0.9)" />
          <Text style={styles.headerText}>{date}</Text>
        </View>
        <View style={styles.headerItem}>
          <Ionicons name="location" size={16} color="rgba(255,255,255,0.9)" />
          <Text style={styles.headerText}>{location}</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 60,
    paddingBottom: 32,
    paddingHorizontal: 16,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    marginBottom: 16,
  },
  typeText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 16,
    lineHeight: 36,
  },
  headerInfo: {
    gap: 12,
  },
  headerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 15,
  },
});
