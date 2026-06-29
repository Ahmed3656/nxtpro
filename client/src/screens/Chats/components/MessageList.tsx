import React, { ReactElement, useEffect, useRef } from 'react';
import { FlatList, StyleSheet } from 'react-native';

import { MessageBubble } from './MessageBubble';

import type { Message } from '@/types';

interface MessageListProps {
  messages: Message[];
  currentUserId: string;
  ListEmptyComponent?: ReactElement;
  ListHeaderComponent?: ReactElement | null;
  onRetryMessage?: (message: Message) => void;
  autoScrollToken?: number;
}

export function MessageList({
  messages,
  currentUserId,
  ListEmptyComponent,
  ListHeaderComponent,
  onRetryMessage,
  autoScrollToken,
}: MessageListProps) {
  const flatListRef = useRef<FlatList>(null);

  useEffect(() => {
    if (messages.length > 0 && autoScrollToken != null) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [autoScrollToken, messages.length]);

  return (
    <FlatList
      ref={flatListRef}
      data={messages}
      keyExtractor={(item) => item.id}
      renderItem={({ item, index }) => {
        const prevId = index > 0 ? messages[index - 1].sender_id : null;
        return (
          <MessageBubble
            message={item}
            prevId={prevId}
            currentUserId={currentUserId}
            onRetryMessage={onRetryMessage}
          />
        );
      }}
      contentContainerStyle={styles.listContent}
      onContentSizeChange={() => {
        if (autoScrollToken != null) {
          flatListRef.current?.scrollToEnd({ animated: true });
        }
      }}
      ListEmptyComponent={ListEmptyComponent}
      ListHeaderComponent={ListHeaderComponent}
    />
  );
}

const styles = StyleSheet.create({
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 16,
  },
});
