import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, StyleSheet, useColorScheme, View } from 'react-native';
import { Chat } from '@/types';

import { useRouter } from 'expo-router';

import { useAuth } from '@/contexts/AuthContext';
import { EmptyState, ErrorState, ListSkeleton } from '@/components';
import { Colors } from '@/constants';
import { ChatUpdatedPayload, createChatSocket } from '@/lib/chatSocket';
import { api } from '@/lib/api';
import { BackendChat, normalizeChatPayload } from '@/lib/api/chats';

import { ChatList, ChatListHeader } from './components';

function upsertChat(chats: Chat[], nextChat: Chat): Chat[] {
  const existingIndex = chats.findIndex((chat) => chat.id === nextChat.id);
  const nextChats = existingIndex === -1 ? [nextChat, ...chats] : [...chats];

  if (existingIndex !== -1) {
    nextChats[existingIndex] = nextChat;
  }

  return nextChats.sort((a, b) => new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime());
}

export function ChatsListScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? 'light'];
  const { token, user, isLoading: isAuthLoading } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [chats, setChats] = useState<Chat[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadChats = useCallback(
    async (showLoader = true) => {
      if (isAuthLoading) return;

      if (!token || !user?.id) {
        setChats([]);
        setError('Sign in to view chats');
        setIsLoading(false);
        return;
      }

      if (showLoader) {
        setIsLoading(true);
      }

      try {
        const nextChats = await api.chats.list(token, user.id);
        setChats(nextChats);
        setError(null);
      } catch (loadError) {
        const message = loadError instanceof Error ? loadError.message : 'Failed to load chats';
        setChats([]);
        setError(message);
      } finally {
        setIsLoading(false);
      }
    },
    [isAuthLoading, token, user?.id],
  );

  useEffect(() => {
    void loadChats();
  }, [loadChats]);

  useEffect(() => {
    if (!token || !user?.id) return;

    const socket = createChatSocket(token);

    const handleConnect = () => {
      void loadChats(false);
    };

    const handleChatUpdated = (payload: ChatUpdatedPayload) => {
      if (payload.chat) {
        const nextChat = normalizeChatPayload(payload.chat as BackendChat, user.id);
        setChats((prev) => upsertChat(prev, nextChat));
        return;
      }

      if (typeof payload.unreadCount === 'number') {
        setChats((prev) =>
          prev.map((chat) => (chat.id === payload.chatId ? { ...chat, unread_count: payload.unreadCount ?? 0 } : chat)),
        );
        return;
      }

      void loadChats(false);
    };

    const handleReconnectRepair = () => {
      void loadChats(false);
    };

    socket.on('connect', handleConnect);
    socket.on('reconnect', handleReconnectRepair);
    socket.on('chat:updated', handleChatUpdated);
    socket.on('message:new', handleReconnectRepair);
    socket.connect();

    return () => {
      socket.off('connect', handleConnect);
      socket.off('reconnect', handleReconnectRepair);
      socket.off('chat:updated', handleChatUpdated);
      socket.off('message:new', handleReconnectRepair);
      socket.disconnect();
    };
  }, [loadChats, token, user?.id]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void loadChats(false);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [loadChats]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadChats(false);
    } finally {
      setRefreshing(false);
    }
  }, [loadChats]);

  const filteredChats = useMemo(
    () => chats.filter((chat) => chat.other_user.name.toLowerCase().includes(searchQuery.toLowerCase())),
    [chats, searchQuery],
  );

  const handleChatPress = (chatId: string) => {
    const chat = chats.find((item) => item.id === chatId);
    router.push({
      pathname: '/chats/[id]',
      params: {
        id: chatId,
        participantName: chat?.other_user.name ?? 'Chat',
        participantPosition: chat?.other_user.position ?? chat?.other_user.role ?? '',
        participantAvatar: chat?.other_user.avatar ?? '',
        participantRole: chat?.other_user.role ?? 'player',
      },
    });
  };

  const emptyTitle = error ? 'Unable to load chats' : searchQuery ? 'No matching chats' : 'No chats yet';
  const emptySubtitle = error ?? (searchQuery ? 'Try a different search' : 'Your conversations will appear here');

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ChatListHeader searchQuery={searchQuery} onSearchChange={setSearchQuery} />
      {isLoading ? (
        <View style={styles.skeletonWrap}>
          <ListSkeleton count={7} lines={2} avatarSize={48} />
        </View>
      ) : (
        <ChatList
          chats={filteredChats}
          onChatPress={handleChatPress}
          refreshing={refreshing}
          onRefresh={onRefresh}
          ListEmptyComponent={
            error ? (
              <ErrorState title={emptyTitle} message={emptySubtitle} />
            ) : (
              <EmptyState icon="chatbubbles-outline" title={emptyTitle} message={emptySubtitle} />
            )
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  skeletonWrap: {
    flex: 1,
  },
});
