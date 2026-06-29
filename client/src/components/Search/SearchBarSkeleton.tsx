import React from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { useSkeletonPulse } from '@/components/Skeleton';
import { useThemeColor } from '@/hooks/useThemeColor';

interface SearchBarSkeletonProps {
  count?: number;
  showAvatar?: boolean;
  lines?: 1 | 2 | 3;
  variant?: 'row' | 'card';
  cardType?: 'player' | 'scout';
}

export function SearchBarSkeleton({
  count = 5,
  showAvatar = true,
  lines = 3,
  variant = 'row',
  cardType = 'player',
}: SearchBarSkeletonProps) {
  const border = useThemeColor({}, 'border');
  const shimmerColor = useThemeColor({}, 'muted');
  const card = useThemeColor({}, 'card');

  return (
    <View>
      {Array.from({ length: count }).map((_, index) => (
        <SkeletonItem
          key={index}
          border={border}
          shimmerColor={shimmerColor}
          card={card}
          showAvatar={showAvatar}
          lines={lines}
          variant={variant}
          cardType={cardType}
          delay={index * 100}
        />
      ))}
    </View>
  );
}

interface SkeletonItemProps {
  border: string;
  shimmerColor: string;
  card: string;
  showAvatar: boolean;
  lines: 1 | 2 | 3;
  variant: 'row' | 'card';
  cardType: 'player' | 'scout';
  delay: number;
}

function SkeletonItem({ border, shimmerColor, card, showAvatar, lines, variant, cardType, delay }: SkeletonItemProps) {
  const opacity = useSkeletonPulse(delay);

  const lineWidths = {
    1: [70],
    2: [65, 45],
    3: [60, 40, 30],
  };

  if (variant === 'card') {
    return (
      <View style={[styles.cardShell, { backgroundColor: card, borderColor: border }]}>
        {cardType === 'player' ? (
          <View style={styles.playerCardRow}>
            <Animated.View style={[styles.playerAvatar, { backgroundColor: shimmerColor, opacity }]} />
            <View style={styles.playerInfo}>
              <Animated.View style={[styles.lineLg, { backgroundColor: shimmerColor, opacity, width: '58%' }]} />
              <Animated.View style={[styles.lineSm, { backgroundColor: shimmerColor, opacity, width: '35%' }]} />
              <Animated.View style={[styles.lineSm, { backgroundColor: shimmerColor, opacity, width: '68%' }]} />
              <View style={styles.playerStatsRow}>
                <Animated.View style={[styles.statChip, { backgroundColor: shimmerColor, opacity }]} />
                <Animated.View style={[styles.statChip, { backgroundColor: shimmerColor, opacity }]} />
                <Animated.View style={[styles.statChip, { backgroundColor: shimmerColor, opacity }]} />
              </View>
            </View>
            <Animated.View style={[styles.playerCta, { backgroundColor: shimmerColor, opacity }]} />
          </View>
        ) : (
          <View style={styles.scoutCardCol}>
            <View style={styles.scoutHeader}>
              <Animated.View style={[styles.scoutAvatar, { backgroundColor: shimmerColor, opacity }]} />
              <View style={styles.scoutInfo}>
                <Animated.View style={[styles.lineLg, { backgroundColor: shimmerColor, opacity, width: '62%' }]} />
                <Animated.View style={[styles.lineSm, { backgroundColor: shimmerColor, opacity, width: '44%' }]} />
                <Animated.View style={[styles.lineSm, { backgroundColor: shimmerColor, opacity, width: '72%' }]} />
              </View>
            </View>
            <View style={styles.badgesRow}>
              <Animated.View style={[styles.badgeChip, { backgroundColor: shimmerColor, opacity }]} />
              <Animated.View style={[styles.badgeChip, { backgroundColor: shimmerColor, opacity }]} />
            </View>
            <View style={styles.scoutStatsRow}>
              <Animated.View style={[styles.scoutStatBox, { backgroundColor: shimmerColor, opacity }]} />
              <Animated.View style={[styles.scoutStatBox, { backgroundColor: shimmerColor, opacity }]} />
            </View>
            <Animated.View style={[styles.scoutButton, { backgroundColor: shimmerColor, opacity }]} />
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.row, { borderBottomColor: border }]}>
      {showAvatar && <Animated.View style={[styles.avatar, { backgroundColor: shimmerColor, opacity }]} />}

      <View style={styles.textContainer}>
        {lineWidths[lines].map((widthPercent, idx) => (
          <Animated.View
            key={idx}
            style={[
              styles.line,
              { backgroundColor: shimmerColor, width: `${widthPercent}%`, opacity },
              idx === 0 && styles.firstLine,
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
  },
  textContainer: {
    flex: 1,
    gap: 6,
  },
  line: {
    height: 10,
    borderRadius: 5,
  },
  firstLine: {
    height: 12,
  },
  cardShell: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  playerCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  playerAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  playerInfo: {
    flex: 1,
    gap: 8,
  },
  lineLg: {
    height: 14,
    borderRadius: 8,
  },
  lineSm: {
    height: 10,
    borderRadius: 6,
  },
  playerStatsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  statChip: {
    width: 52,
    height: 12,
    borderRadius: 8,
  },
  playerCta: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  scoutCardCol: {
    gap: 12,
  },
  scoutHeader: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  scoutAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  scoutInfo: {
    flex: 1,
    gap: 8,
  },
  badgesRow: {
    flexDirection: 'row',
    gap: 8,
  },
  badgeChip: {
    width: 82,
    height: 24,
    borderRadius: 8,
  },
  scoutStatsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  scoutStatBox: {
    flex: 1,
    height: 40,
    borderRadius: 8,
  },
  scoutButton: {
    height: 40,
    borderRadius: 8,
  },
});
