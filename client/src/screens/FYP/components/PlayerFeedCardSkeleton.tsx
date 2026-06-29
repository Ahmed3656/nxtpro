import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

type PlayerFeedCardSkeletonProps = {
  presentation?: 'feed' | 'reels';
  reelHeight?: number;
};

function usePulse() {
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.8,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 900,
          useNativeDriver: true,
        }),
      ]),
    );

    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return opacity;
}

export function FeedHeaderSkeleton() {
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');
  const opacity = usePulse();

  return (
    <View style={[styles.feedHeader, { backgroundColor: card, borderColor: border }]}>
      <View style={styles.feedHeaderTop}>
        <Animated.View style={[styles.feedAvatar, { backgroundColor: muted, opacity }]} />
        <Animated.View style={[styles.feedSearch, { backgroundColor: muted, opacity }]} />
      </View>
      <View style={styles.feedActions}>
        <Animated.View style={[styles.feedAction, { backgroundColor: muted, opacity }]} />
        <Animated.View style={[styles.feedAction, { backgroundColor: muted, opacity }]} />
        <Animated.View style={[styles.feedAction, { backgroundColor: muted, opacity }]} />
      </View>
    </View>
  );
}

export function PlayerFeedCardSkeleton({ presentation = 'feed', reelHeight }: PlayerFeedCardSkeletonProps) {
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');
  const opacity = usePulse();

  if (presentation === 'reels') {
    return (
      <View style={[styles.reelCard, { height: reelHeight ?? 680 }]}>
        <Animated.View style={[styles.reelMedia, { opacity }]} />
        <View style={styles.reelRail}>
          <Animated.View style={[styles.reelAvatar, { backgroundColor: muted, opacity }]} />
          <Animated.View style={[styles.reelIcon, { backgroundColor: muted, opacity }]} />
          <Animated.View style={[styles.reelIcon, { backgroundColor: muted, opacity }]} />
          <Animated.View style={[styles.reelIcon, { backgroundColor: muted, opacity }]} />
          <Animated.View style={[styles.reelIcon, { backgroundColor: muted, opacity }]} />
        </View>
        <View style={styles.reelCaption}>
          <Animated.View style={[styles.reelName, { backgroundColor: muted, opacity }]} />
          <Animated.View style={[styles.reelLine, { backgroundColor: muted, opacity }]} />
          <Animated.View style={[styles.reelLineShort, { backgroundColor: muted, opacity }]} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
      <View style={styles.header}>
        <Animated.View style={[styles.avatar, { backgroundColor: muted, opacity }]} />
        <View style={styles.infoCol}>
          <Animated.View style={[styles.lineLg, { backgroundColor: muted, opacity }]} />
          <Animated.View style={[styles.lineMd, { backgroundColor: muted, opacity }]} />
        </View>
        <Animated.View style={[styles.connectBtn, { backgroundColor: muted, opacity }]} />
      </View>

      <Animated.View style={[styles.media, { backgroundColor: muted, opacity }]} />

      <View style={[styles.actions, { borderTopColor: border }]}>
        <View style={styles.actionsLeft}>
          <Animated.View style={[styles.iconChip, { backgroundColor: muted, opacity }]} />
          <Animated.View style={[styles.iconChip, { backgroundColor: muted, opacity }]} />
          <Animated.View style={[styles.iconChip, { backgroundColor: muted, opacity }]} />
        </View>
        <Animated.View style={[styles.iconChip, { backgroundColor: muted, opacity }]} />
      </View>

      <View style={styles.infoBottom}>
        <Animated.View style={[styles.badgeRow, { backgroundColor: muted, opacity }]} />
        <Animated.View style={[styles.bioLine, { backgroundColor: muted, opacity }]} />
        <Animated.View style={[styles.bioLineShort, { backgroundColor: muted, opacity }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  feedHeader: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
    gap: 12,
  },
  feedHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  feedAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  feedSearch: {
    flex: 1,
    height: 42,
    borderRadius: 21,
  },
  feedActions: {
    flexDirection: 'row',
    gap: 10,
  },
  feedAction: {
    flex: 1,
    height: 30,
    borderRadius: 8,
  },
  card: {
    marginBottom: 16,
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  infoCol: {
    flex: 1,
    gap: 8,
  },
  lineLg: {
    width: '60%',
    height: 14,
    borderRadius: 7,
  },
  lineMd: {
    width: '45%',
    height: 10,
    borderRadius: 6,
  },
  connectBtn: {
    width: 88,
    height: 34,
    borderRadius: 8,
  },
  media: {
    width: '100%',
    aspectRatio: 9 / 16,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  actionsLeft: {
    flexDirection: 'row',
    gap: 10,
  },
  iconChip: {
    width: 34,
    height: 14,
    borderRadius: 7,
  },
  infoBottom: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 10,
  },
  badgeRow: {
    width: '62%',
    height: 18,
    borderRadius: 9,
  },
  bioLine: {
    width: '88%',
    height: 10,
    borderRadius: 6,
  },
  bioLineShort: {
    width: '66%',
    height: 10,
    borderRadius: 6,
  },
  reelCard: {
    width: '100%',
    overflow: 'hidden',
    backgroundColor: '#000000',
  },
  reelMedia: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#1f2937',
  },
  reelRail: {
    position: 'absolute',
    right: 10,
    bottom: 88,
    width: 56,
    alignItems: 'center',
    gap: 18,
  },
  reelAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#ffffff60',
  },
  reelIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  reelCaption: {
    position: 'absolute',
    left: 14,
    right: 78,
    bottom: 24,
    gap: 9,
  },
  reelName: {
    width: '52%',
    height: 18,
    borderRadius: 9,
  },
  reelLine: {
    width: '86%',
    height: 12,
    borderRadius: 6,
  },
  reelLineShort: {
    width: '62%',
    height: 12,
    borderRadius: 6,
  },
});
