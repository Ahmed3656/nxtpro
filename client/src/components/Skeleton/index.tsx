import React, { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  View,
} from 'react-native';
import type { DimensionValue, StyleProp, ViewStyle } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

export function useSkeletonPulse(delay = 0) {
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.8,
          duration: 900,
          delay,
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
  }, [delay, opacity]);

  return opacity;
}

type SkeletonOpacity = Animated.Value | Animated.AnimatedInterpolation<number>;

interface SkeletonBoxProps {
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  color?: string;
  opacity?: SkeletonOpacity;
  style?: StyleProp<ViewStyle>;
}

export function SkeletonBox({
  width = '100%',
  height = 12,
  radius = 6,
  color,
  opacity,
  style,
}: SkeletonBoxProps) {
  const muted = useThemeColor({}, 'muted');
  const fallbackOpacity = useSkeletonPulse();
  const animatedOpacity = opacity ?? fallbackOpacity;

  return (
    <Animated.View
      style={[
        styles.box,
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: color ?? muted,
          opacity: animatedOpacity,
        },
        style,
      ]}
    />
  );
}

export function SkeletonCircle({
  size = 44,
  color,
  opacity,
  style,
}: {
  size?: number;
  color?: string;
  opacity?: SkeletonOpacity;
  style?: StyleProp<ViewStyle>;
}) {
  return <SkeletonBox width={size} height={size} radius={size / 2} color={color} opacity={opacity} style={style} />;
}

export function SkeletonText({
  lines = 3,
  widths = ['68%', '52%', '38%'],
  opacity,
}: {
  lines?: number;
  widths?: DimensionValue[];
  opacity?: SkeletonOpacity;
}) {
  return (
    <View style={styles.textStack}>
      {Array.from({ length: lines }).map((_, index) => (
        <SkeletonBox
          key={index}
          width={widths[index] ?? widths[widths.length - 1] ?? '64%'}
          height={index === 0 ? 14 : 10}
          radius={7}
          opacity={opacity}
        />
      ))}
    </View>
  );
}

interface ListSkeletonProps {
  count?: number;
  lines?: 1 | 2 | 3;
  avatarSize?: number;
  avatarShape?: 'circle' | 'rounded';
  showAvatar?: boolean;
  showTrailing?: boolean;
  variant?: 'row' | 'card';
  style?: StyleProp<ViewStyle>;
}

export function ListSkeleton({
  count = 5,
  lines = 3,
  avatarSize = 44,
  avatarShape = 'circle',
  showAvatar = true,
  showTrailing = false,
  variant = 'row',
  style,
}: ListSkeletonProps) {
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const opacity = useSkeletonPulse();
  const lineWidths: Record<1 | 2 | 3, DimensionValue[]> = {
    1: ['70%'],
    2: ['68%', '46%'],
    3: ['70%', '52%', '36%'],
  };

  return (
    <View style={[styles.list, style]}>
      {Array.from({ length: count }).map((_, index) => (
        <View
          key={index}
          style={[
            variant === 'card' ? styles.cardRow : styles.row,
            variant === 'card'
              ? { backgroundColor: card, borderColor: border }
              : { borderBottomColor: border },
          ]}
        >
          {showAvatar ? (
            <SkeletonBox
              width={avatarSize}
              height={avatarSize}
              radius={avatarShape === 'circle' ? avatarSize / 2 : 8}
              opacity={opacity}
            />
          ) : null}
          <View style={styles.rowBody}>
            <SkeletonText lines={lines} widths={lineWidths[lines]} opacity={opacity} />
          </View>
          {showTrailing ? <SkeletonCircle size={36} opacity={opacity} /> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    overflow: 'hidden',
  },
  textStack: {
    gap: 8,
  },
  list: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
  },
});
