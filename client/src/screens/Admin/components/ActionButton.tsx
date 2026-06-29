import React from 'react';
import { StyleProp, StyleSheet, Text, TouchableOpacity, ViewStyle } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

interface ActionButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'secondary' | 'danger';
  style?: StyleProp<ViewStyle>;
}

export function ActionButton({ label, onPress, disabled, tone = 'primary', style }: ActionButtonProps) {
  const brand = useThemeColor({}, 'brand');
  const brandForeground = useThemeColor({}, 'brandForeground');
  const destructive = useThemeColor({}, 'destructive');
  const destructiveForeground = useThemeColor({}, 'destructiveForeground');
  const muted = useThemeColor({}, 'muted');
  const defaultForeground = useThemeColor({}, 'text');
  const background = tone === 'primary' ? brand : tone === 'danger' ? destructive : muted;
  const color = tone === 'secondary' ? defaultForeground : tone === 'danger' ? destructiveForeground : brandForeground;

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, style, { backgroundColor: background, opacity: disabled ? 0.55 : 1 }]}
    >
      <Text style={[styles.text, { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
  },
});
