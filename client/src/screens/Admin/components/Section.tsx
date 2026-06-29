import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

interface SectionProps {
  title?: string;
  children: React.ReactNode;
}

export function Section({ title, children }: SectionProps) {
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const foreground = useThemeColor({}, 'cardForeground');

  return (
    <View style={[styles.section, { backgroundColor: card, borderColor: border }]}>
      {title ? <Text style={[styles.title, { color: foreground }]}>{title}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    padding: 12,
    gap: 8,
    minWidth: 150,
    flexGrow: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
});
