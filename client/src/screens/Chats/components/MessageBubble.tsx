import React from 'react';
import { StyleSheet, Text, TouchableOpacity, useColorScheme, View } from 'react-native';

import { Colors } from '@/constants';

import type { Message } from '@/types';

interface MessageBubbleProps {
  message: Message;
  prevId: string | null;
  currentUserId: string;
  onRetryMessage?: (message: Message) => void;
}

function formatMessageTime(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function MessageBubble({ message, prevId, currentUserId, onRetryMessage }: MessageBubbleProps) {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? 'light'];
  const isOwn = message.sender_id === currentUserId;
  const sameSender = prevId === message.sender_id;
  const isFailed = message.delivery_status === 'failed';
  const isPending = message.delivery_status === 'pending';
  const statusText = isFailed ? 'Failed. Tap to retry' : isPending ? 'Sending...' : formatMessageTime(message.created_at);
  const bubbleStyle = [
    styles.bubble,
    isOwn
      ? { backgroundColor: theme.brand, borderBottomRightRadius: 4, borderTopRightRadius: sameSender ? 4 : 12 }
      : { backgroundColor: theme.muted, borderBottomLeftRadius: 4, borderTopLeftRadius: sameSender ? 4 : 12 },
    isFailed && styles.failedBubble,
  ];
  const bubbleContent = (
    <>
      <Text style={[styles.content, { color: isOwn ? theme.brandForeground : theme.text }]}>{message.content}</Text>
      <Text
        style={[
          styles.timestamp,
          { color: isOwn ? theme.brandForeground : theme.mutedForeground },
          isOwn && styles.ownTimestamp,
          isFailed && { color: theme.destructive, opacity: 1 },
        ]}
      >
        {statusText}
      </Text>
    </>
  );

  return (
    <View style={[styles.container, isOwn ? styles.ownMessage : styles.otherMessage, sameSender && { marginTop: -12 }]}>
      {isFailed && onRetryMessage ? (
        <TouchableOpacity style={bubbleStyle} onPress={() => onRetryMessage(message)} activeOpacity={0.75}>
          {bubbleContent}
        </TouchableOpacity>
      ) : (
        <View style={bubbleStyle}>{bubbleContent}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
  },
  ownMessage: {
    justifyContent: 'flex-end',
  },
  otherMessage: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '75%',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  content: {
    fontSize: 14,
    lineHeight: 20,
  },
  timestamp: {
    fontSize: 11,
    marginTop: 4,
  },
  ownTimestamp: {
    opacity: 0.7,
  },
  failedBubble: {
    opacity: 0.9,
  },
});
