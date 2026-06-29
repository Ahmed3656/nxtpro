import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';

interface BadgeProps {
  variant?: 'default' | 'secondary' | 'destructive' | 'outline';
  children: React.ReactNode;
  style?: ViewStyle;
}

export function Badge({ variant = 'default', children, style }: BadgeProps) {
  return (
    <View style={[styles.base, styles[variant], style]}>
      <Text style={[styles.text, styles[`text_${variant}`]]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
  },
  default: {
    backgroundColor: '#0a0a0a',
    borderColor: 'transparent',
  },
  secondary: {
    backgroundColor: '#f3f4f6',
    borderColor: 'transparent',
  },
  destructive: {
    backgroundColor: '#ef4444',
    borderColor: 'transparent',
  },
  outline: {
    backgroundColor: 'transparent',
    borderColor: '#e5e7eb',
  },
  text: {
    fontSize: 12,
    fontWeight: '500',
  },
  text_default: {
    color: '#ffffff',
  },
  text_secondary: {
    color: '#0a0a0a',
  },
  text_destructive: {
    color: '#ffffff',
  },
  text_outline: {
    color: '#0a0a0a',
  },
});
