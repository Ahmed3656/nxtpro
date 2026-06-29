import React from 'react';
import { Platform, StyleSheet, TextInput, useColorScheme, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { Colors } from '@/constants';

interface ChatListHeaderProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
}

export function ChatListHeader({ searchQuery, onSearchChange }: ChatListHeaderProps) {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? 'light'];

  return (
    <View style={[styles.container, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
      <View
        style={[
          styles.searchContainer,
          { backgroundColor: theme.muted, borderColor: theme.border, paddingVertical: Platform.OS === 'ios' ? 10 : 0 },
        ]}
      >
        <Ionicons name="search" size={16} color={theme.mutedForeground} />
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          placeholder="Search chats..."
          placeholderTextColor={theme.mutedForeground}
          value={searchQuery}
          onChangeText={onSearchChange}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    paddingHorizontal: 12,
    gap: 8,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
});
