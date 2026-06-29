import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle } from 'react-native';

import { ErrorState, LoadingState } from '@/components';
import { useThemeColor } from '@/hooks/useThemeColor';

export function BodyText({ children }: { children: React.ReactNode }) {
  const color = useThemeColor({}, 'mutedForeground');
  return <Text style={[styles.bodyText, { color }]}>{children}</Text>;
}

export function ThemedValueText({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
}) {
  const color = useThemeColor({}, 'cardForeground');
  return <Text style={[style, { color }]}>{children}</Text>;
}

export function LoadingOrError({ loading, error }: { loading: boolean; error: string | null }) {
  if (loading) {
    return <LoadingState title="Loading admin data..." compact />;
  }

  if (error) {
    return <ErrorState title="Unable to load admin data" message={error} compact />;
  }

  return null;
}

const styles = StyleSheet.create({
  bodyText: {
    fontSize: 13,
  },
});
