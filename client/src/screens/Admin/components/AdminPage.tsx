import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

interface AdminPageProps {
  title: string;
  children: React.ReactNode;
  refreshing: boolean;
  onRefresh: () => void;
}

export function AdminPage({ title, children, refreshing, onRefresh }: AdminPageProps) {
  const background = useThemeColor({}, 'background');
  const foreground = useThemeColor({}, 'text');

  return (
    <ScrollView
      style={[styles.page, { backgroundColor: background }]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Text style={[styles.title, { color: foreground }]}>{title}</Text>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
  },
});
