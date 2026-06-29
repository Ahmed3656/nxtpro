import React from 'react';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';

import { useSkeletonPulse } from '@/components/Skeleton';
import { useThemeColor } from '@/hooks/useThemeColor';

export function EventsListSkeleton() {
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');
  const opacity = useSkeletonPulse();

  return (
    <View>
      {Array.from({ length: 4 }).map((_, index) => (
        <View key={index} style={[styles.eventCard, { backgroundColor: card, borderColor: border }]}>
          <Animated.View style={[styles.eventIcon, { backgroundColor: muted, opacity }]} />
          <View style={styles.eventContent}>
            <View style={styles.eventHeader}>
              <Animated.View style={[styles.eventTitle, { backgroundColor: muted, opacity }]} />
              <Animated.View style={[styles.typeBadge, { backgroundColor: muted, opacity }]} />
            </View>
            <Animated.View style={[styles.detailLine, { backgroundColor: muted, opacity }]} />
            <Animated.View style={[styles.detailLineShort, { backgroundColor: muted, opacity }]} />
            <View style={styles.progressRow}>
              <Animated.View style={[styles.progressBar, { backgroundColor: muted, opacity }]} />
              <Animated.View style={[styles.progressText, { backgroundColor: muted, opacity }]} />
            </View>
            <View style={styles.actionRow}>
              <Animated.View style={[styles.actionButton, { backgroundColor: muted, opacity }]} />
              <Animated.View style={[styles.iconButton, { backgroundColor: muted, opacity }]} />
              <Animated.View style={[styles.iconButton, { backgroundColor: muted, opacity }]} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

export function EventDetailsSkeleton() {
  const backgroundColor = useThemeColor({}, 'background');
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');
  const opacity = useSkeletonPulse();

  return (
    <ScrollView style={[styles.screen, { backgroundColor }]} showsVerticalScrollIndicator={false}>
      <View style={styles.detailsHero}>
        <Animated.View style={[styles.detailsBadge, { backgroundColor: muted, opacity }]} />
        <Animated.View style={[styles.detailsTitle, { backgroundColor: muted, opacity }]} />
        <Animated.View style={[styles.detailsMeta, { backgroundColor: muted, opacity }]} />
        <Animated.View style={[styles.detailsMetaShort, { backgroundColor: muted, opacity }]} />
      </View>

      <View style={styles.quickInfoGrid}>
        {Array.from({ length: 4 }).map((_, index) => (
          <View key={index} style={[styles.quickInfoCard, { backgroundColor: card, borderColor: border }]}>
            <Animated.View style={[styles.quickIcon, { backgroundColor: muted, opacity }]} />
            <Animated.View style={[styles.quickValue, { backgroundColor: muted, opacity }]} />
            <Animated.View style={[styles.quickLabel, { backgroundColor: muted, opacity }]} />
          </View>
        ))}
      </View>

      <View style={styles.detailsContent}>
        <Animated.View style={[styles.registerButton, { backgroundColor: muted, opacity }]} />

        {Array.from({ length: 4 }).map((_, index) => (
          <View key={index} style={[styles.sectionCard, { backgroundColor: card, borderColor: border }]}>
            <Animated.View style={[styles.sectionTitle, { backgroundColor: muted, opacity }]} />
            <Animated.View style={[styles.sectionLine, { backgroundColor: muted, opacity }]} />
            <Animated.View style={[styles.sectionLine, { backgroundColor: muted, opacity }]} />
            <Animated.View style={[styles.sectionLineShort, { backgroundColor: muted, opacity }]} />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  eventCard: {
    flexDirection: 'row',
    gap: 16,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  eventIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  eventContent: {
    flex: 1,
    gap: 12,
  },
  eventHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  eventTitle: {
    flex: 1,
    height: 16,
    borderRadius: 8,
  },
  typeBadge: {
    width: 66,
    height: 22,
    borderRadius: 11,
  },
  detailLine: {
    width: '72%',
    height: 12,
    borderRadius: 6,
  },
  detailLineShort: {
    width: '56%',
    height: 12,
    borderRadius: 6,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressBar: {
    flex: 1,
    height: 6,
    borderRadius: 3,
  },
  progressText: {
    width: 48,
    height: 10,
    borderRadius: 5,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionButton: {
    flex: 1,
    height: 36,
    borderRadius: 8,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
  },
  detailsHero: {
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 28,
    gap: 12,
  },
  detailsBadge: {
    width: 90,
    height: 28,
    borderRadius: 14,
  },
  detailsTitle: {
    width: '78%',
    height: 28,
    borderRadius: 14,
  },
  detailsMeta: {
    width: '54%',
    height: 14,
    borderRadius: 7,
  },
  detailsMetaShort: {
    width: '44%',
    height: 14,
    borderRadius: 7,
  },
  quickInfoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  quickInfoCard: {
    width: '47%',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  quickIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  quickValue: {
    width: '58%',
    height: 14,
    borderRadius: 7,
  },
  quickLabel: {
    width: '42%',
    height: 10,
    borderRadius: 5,
  },
  detailsContent: {
    padding: 16,
    gap: 16,
  },
  registerButton: {
    height: 48,
    borderRadius: 8,
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 10,
  },
  sectionTitle: {
    width: '42%',
    height: 18,
    borderRadius: 9,
    marginBottom: 4,
  },
  sectionLine: {
    width: '92%',
    height: 12,
    borderRadius: 6,
  },
  sectionLineShort: {
    width: '64%',
    height: 12,
    borderRadius: 6,
  },
});
