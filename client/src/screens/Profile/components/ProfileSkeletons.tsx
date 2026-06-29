import React from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';

import { useSkeletonPulse } from '@/components/Skeleton';
import { useThemeColor } from '@/hooks/useThemeColor';

function ProfileHeaderSkeleton({ compact = false }: { compact?: boolean }) {
  const brand = useThemeColor({}, 'brand');
  const accent = useThemeColor({}, 'accent');
  const muted = useThemeColor({}, 'muted');
  const opacity = useSkeletonPulse();

  return (
    <LinearGradient colors={[brand, accent]} style={styles.header}>
      <Animated.View style={[styles.avatar, { backgroundColor: muted, opacity }]} />
      <Animated.View style={[styles.nameLine, { backgroundColor: '#ffffff40', opacity }]} />
      <Animated.View style={[styles.metaLine, { backgroundColor: '#ffffff40', opacity }]} />
      {!compact ? (
        <View style={styles.headerMeta}>
          <Animated.View style={[styles.headerChip, { backgroundColor: '#ffffff35', opacity }]} />
          <Animated.View style={[styles.headerChip, { backgroundColor: '#ffffff35', opacity }]} />
        </View>
      ) : null}
    </LinearGradient>
  );
}

function StatRowSkeleton() {
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');
  const opacity = useSkeletonPulse();

  return (
    <View style={[styles.statCard, { backgroundColor: card, borderColor: border }]}>
      {[0, 1, 2].map((item) => (
        <View key={item} style={styles.statItem}>
          <Animated.View style={[styles.statValue, { backgroundColor: muted, opacity }]} />
          <Animated.View style={[styles.statLabel, { backgroundColor: muted, opacity }]} />
        </View>
      ))}
    </View>
  );
}

function SectionSkeleton({ rows = 3 }: { rows?: number }) {
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');
  const opacity = useSkeletonPulse();

  return (
    <View style={[styles.sectionCard, { backgroundColor: card, borderColor: border }]}>
      <Animated.View style={[styles.sectionTitle, { backgroundColor: muted, opacity }]} />
      {Array.from({ length: rows }).map((_, index) => (
        <Animated.View
          key={index}
          style={[
            styles.sectionLine,
            index === rows - 1 ? styles.sectionLineShort : null,
            { backgroundColor: muted, opacity },
          ]}
        />
      ))}
    </View>
  );
}

export function PlayerProfileSkeleton() {
  return (
    <View style={styles.screen}>
      <ProfileHeaderSkeleton />
      <View style={styles.content}>
        <SectionSkeleton rows={2} />
        <StatRowSkeleton />
        <View style={styles.tabRow}>
          {[0, 1, 2, 3].map((item) => (
            <View key={item} style={styles.tabShell}>
              <SectionSkeleton rows={1} />
            </View>
          ))}
        </View>
        <SectionSkeleton rows={4} />
        <SectionSkeleton rows={3} />
      </View>
    </View>
  );
}

export function ScoutProfileSkeleton() {
  return (
    <View style={styles.screen}>
      <ProfileHeaderSkeleton compact />
      <View style={styles.content}>
        <StatRowSkeleton />
        <SectionSkeleton rows={3} />
        <SectionSkeleton rows={2} />
        <SectionSkeleton rows={2} />
        <SectionSkeleton rows={2} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    paddingTop: 60,
    paddingBottom: 34,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.72)',
    marginBottom: 16,
  },
  nameLine: {
    width: 180,
    height: 24,
    borderRadius: 12,
    marginBottom: 10,
  },
  metaLine: {
    width: 132,
    height: 16,
    borderRadius: 8,
  },
  headerMeta: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
  },
  headerChip: {
    width: 96,
    height: 16,
    borderRadius: 8,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  statCard: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 12,
    padding: 18,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
  },
  statValue: {
    width: 44,
    height: 20,
    borderRadius: 10,
  },
  statLabel: {
    width: 58,
    height: 10,
    borderRadius: 5,
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 10,
  },
  sectionTitle: {
    width: '46%',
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
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
  },
  tabShell: {
    flex: 1,
  },
});
