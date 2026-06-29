import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface AnimatedRefreshIndicatorProps {
  refreshing: boolean;
  iconName: keyof typeof Ionicons.glyphMap;
  label?: string;
}

export function AnimatedRefreshIndicator({ refreshing, iconName, label: _label }: AnimatedRefreshIndicatorProps) {
  const iconColor = useThemeColor({}, 'tabIconDefault');

  const breath = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!refreshing) return;

    breath.setValue(1);
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 1.2,
          duration: 460,
          useNativeDriver: true,
        }),
        Animated.timing(breath, {
          toValue: 1,
          duration: 460,
          useNativeDriver: true,
        }),
      ]),
    );

    pulse.start();

    return () => {
      pulse.stop();
    };
  }, [breath, refreshing]);

  if (!refreshing) return null;

  return (
    <View pointerEvents="none" style={styles.container}>
      <Animated.View style={{ transform: [{ scale: breath }] }}>
        <Ionicons name={iconName} size={24} color={iconColor} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 14,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 20,
  },
});
