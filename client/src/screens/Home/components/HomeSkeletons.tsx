import React from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { useSkeletonPulse } from '@/components/Skeleton';
import { useThemeColor } from '@/hooks/useThemeColor';

export function SectionHeaderSkeleton() {
  const muted = useThemeColor({}, 'muted');
  const opacity = useSkeletonPulse();

  return (
    <View style={styles.headerWrap}>
      <View>
        <Animated.View style={[styles.titleLine, { backgroundColor: muted, opacity }]} />
        <Animated.View style={[styles.subtitleLine, { backgroundColor: muted, opacity }]} />
      </View>
      <Animated.View style={[styles.viewAllLine, { backgroundColor: muted, opacity }]} />
    </View>
  );
}

export function PlayerGridSkeleton({ count = 4 }: { count?: number }) {
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');
  const opacity = useSkeletonPulse();

  return (
    <View style={styles.playerGrid}>
      {Array.from({ length: count }).map((_, index) => (
        <View key={index} style={[styles.playerCard, { backgroundColor: card, borderColor: border }]}>
          <Animated.View style={[styles.playerImage, { backgroundColor: muted, opacity }]} />
          <Animated.View style={[styles.playerName, { backgroundColor: muted, opacity }]} />
          <Animated.View style={[styles.playerMeta, { backgroundColor: muted, opacity }]} />
          <Animated.View style={[styles.playerMetaLong, { backgroundColor: muted, opacity }]} />
        </View>
      ))}
    </View>
  );
}

export function EventListSkeleton({ count = 3 }: { count?: number }) {
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');
  const opacity = useSkeletonPulse();

  return (
    <View style={styles.eventList}>
      {Array.from({ length: count }).map((_, index) => (
        <View key={index} style={[styles.eventCard, { backgroundColor: card, borderColor: border }]}>
          <Animated.View style={[styles.eventIcon, { backgroundColor: muted, opacity }]} />
          <View style={styles.eventTextCol}>
            <Animated.View style={[styles.eventTitle, { backgroundColor: muted, opacity }]} />
            <Animated.View style={[styles.eventRow, { backgroundColor: muted, opacity }]} />
            <Animated.View style={[styles.eventRowShort, { backgroundColor: muted, opacity }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function HighlightListSkeleton({ count = 2 }: { count?: number }) {
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const opacity = useSkeletonPulse();

  return (
    <View style={styles.highlightList}>
      {Array.from({ length: count }).map((_, index) => (
        <View key={index} style={[styles.highlightCard, { borderColor: border }]}>
          <Animated.View style={[styles.highlightMedia, { backgroundColor: muted, opacity }]} />
          <View style={styles.highlightOverlay}>
            <Animated.View style={[styles.highlightTitle, { backgroundColor: '#ffffff30', opacity }]} />
            <Animated.View style={[styles.highlightMeta, { backgroundColor: '#ffffff30', opacity }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  headerWrap: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  titleLine: {
    width: 150,
    height: 22,
    borderRadius: 8,
  },
  subtitleLine: {
    marginTop: 8,
    width: 130,
    height: 12,
    borderRadius: 6,
  },
  viewAllLine: {
    width: 66,
    height: 12,
    borderRadius: 6,
    marginTop: 6,
  },
  playerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  playerCard: {
    flex: 1,
    minWidth: '47%',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  playerImage: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 8,
    marginBottom: 12,
  },
  playerName: {
    width: '64%',
    height: 14,
    borderRadius: 7,
    marginBottom: 8,
  },
  playerMeta: {
    width: '48%',
    height: 10,
    borderRadius: 6,
    marginBottom: 7,
  },
  playerMetaLong: {
    width: '78%',
    height: 10,
    borderRadius: 6,
  },
  eventList: {
    gap: 12,
  },
  eventCard: {
    flexDirection: 'row',
    gap: 16,
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
  },
  eventIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  eventTextCol: {
    flex: 1,
    gap: 8,
  },
  eventTitle: {
    width: '72%',
    height: 14,
    borderRadius: 7,
  },
  eventRow: {
    width: '56%',
    height: 10,
    borderRadius: 6,
  },
  eventRowShort: {
    width: '42%',
    height: 10,
    borderRadius: 6,
  },
  highlightList: {
    gap: 12,
  },
  highlightCard: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
  },
  highlightMedia: {
    width: '100%',
    aspectRatio: 16 / 9,
  },
  highlightOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 16,
    gap: 8,
  },
  highlightTitle: {
    width: '72%',
    height: 13,
    borderRadius: 6,
  },
  highlightMeta: {
    width: '38%',
    height: 10,
    borderRadius: 5,
  },
});
