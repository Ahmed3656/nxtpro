import React, { ReactElement } from 'react';
import { FlatList, RefreshControl, StyleSheet } from 'react-native';
import { Chat } from '@/types';

import { ChatListItem } from './ChatListItem';

interface ChatListProps {
  chats: Chat[];
  onChatPress: (chatId: string) => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  ListEmptyComponent?: ReactElement;
}

export function ChatList({ chats, onChatPress, refreshing, onRefresh, ListEmptyComponent }: ChatListProps) {
  return (
    <FlatList
      data={chats}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <ChatListItem chat={item} onPress={() => onChatPress(item.id)} />}
      contentContainerStyle={styles.listContent}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing ?? false} onRefresh={onRefresh} /> : undefined}
      ListEmptyComponent={ListEmptyComponent}
    />
  );
}

const styles = StyleSheet.create({
  listContent: {
    flexGrow: 1,
  },
});
