import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import { Chat, Message } from '@/types';

import { useLocalSearchParams } from 'expo-router';

import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { EmptyState, ErrorState, ListSkeleton } from '@/components';
import { Colors } from '@/constants';
import {
  ChatSocket,
  createChatSocket,
  joinChatRoom,
  leaveChatRoom,
  markChatRoomRead,
  MessageNewPayload,
} from '@/lib/chatSocket';
import { api } from '@/lib/api';
import { BackendMessage, normalizeMessagePayload } from '@/lib/api/chats';

import { MessageInput, MessageList } from './components';

const PAGE_SIZE = 50;

function isConcreteRouteParam(value: string | undefined): value is string {
  return Boolean(value && !value.startsWith('[') && !value.endsWith(']'));
}

function createClientMessageId(): string {
  return `client-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function mergeMessage(messages: Message[], nextMessage: Message): Message[] {
  const existingIndex = messages.findIndex(
    (message) =>
      message.id === nextMessage.id ||
      (!!nextMessage.client_message_id && message.client_message_id === nextMessage.client_message_id),
  );

  if (existingIndex === -1) {
    return [...messages, nextMessage];
  }

  const nextMessages = [...messages];
  nextMessages[existingIndex] = {
    ...nextMessages[existingIndex],
    ...nextMessage,
    delivery_status: nextMessage.delivery_status ?? 'sent',
  };
  return nextMessages;
}

export function ChatScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? 'light'];
  const { token, user, isLoading: isAuthLoading } = useAuth();
  const { error: showError, success: showSuccess } = useToast();

  const chatId = isConcreteRouteParam(params.id) ? params.id : '';
  const currentUserId = user?.id ?? '';
  const socketRef = useRef<ChatSocket | null>(null);

  const [chat, setChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [totalMessages, setTotalMessages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [isAccepting, setIsAccepting] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [autoScrollToken, setAutoScrollToken] = useState(0);

  const updateChatPreview = useCallback((message: Message) => {
    setChat((prev) =>
      prev
        ? {
            ...prev,
            unread_count: 0,
            last_message_at: message.created_at,
            last_message_preview: message.content,
          }
        : prev,
    );
  }, []);

  const markThreadRead = useCallback(async () => {
    if (!token || !chatId) return;

    markChatRoomRead(socketRef.current, chatId);
    setChat((prev) => (prev ? { ...prev, unread_count: 0 } : prev));

    try {
      await api.chats.markRead(token, chatId);
    } catch {
      // Reconnect/focus refetch repairs read state if this best-effort call fails.
    }
  }, [chatId, token]);

  const loadThread = useCallback(
    async (showLoader = true) => {
      if (isAuthLoading) return;

      if (!chatId) {
        setError('Chat not found');
        setIsLoading(false);
        return;
      }

      if (!token || !currentUserId) {
        setError('Sign in to view this chat');
        setIsLoading(false);
        return;
      }

      if (showLoader) {
        setIsLoading(true);
      }

      try {
        const [nextChat, nextMessages] = await Promise.all([
          api.chats.get(token, chatId, currentUserId),
          api.chats.messages(token, chatId, { limit: PAGE_SIZE, offset: 0 }),
        ]);
        setChat(nextChat);
        setMessages(nextMessages.data);
        setTotalMessages(nextMessages.total);
        setAutoScrollToken((value) => value + 1);
        setError(null);

        if (nextChat.unread_count > 0) {
          void markThreadRead();
        }
      } catch (loadError) {
        const message = loadError instanceof Error ? loadError.message : 'Failed to load chat';
        setError(message);
        setMessages([]);
      } finally {
        setIsLoading(false);
      }
    },
    [chatId, currentUserId, isAuthLoading, markThreadRead, token],
  );

  useEffect(() => {
    void loadThread();
  }, [loadThread]);

  const persistOutgoingMessage = useCallback(
    async (message: Message) => {
      if (!token || !chatId || !currentUserId) return;

      setSendError(null);

      try {
        const sentMessage = await api.chats.sendMessage(token, chatId, {
          content: message.content,
          messageType: message.message_type,
          attachmentUrl: message.attachment_url,
          clientMessageId: message.client_message_id,
        });
        setMessages((prev) => mergeMessage(prev, sentMessage));
        updateChatPreview(sentMessage);
        setAutoScrollToken((value) => value + 1);
      } catch (sendFailure) {
        const errorMessage = sendFailure instanceof Error ? sendFailure.message : 'Failed to send message';
        setSendError(errorMessage);
        setMessages((prev) =>
          prev.map((item) =>
            item.client_message_id === message.client_message_id || item.id === message.id
              ? { ...item, delivery_status: 'failed' }
              : item,
          ),
        );
      }
    },
    [chatId, currentUserId, token, updateChatPreview],
  );

  const handleSendMessage = useCallback(
    (content: string) => {
      if (!chatId || !currentUserId) return;

      const clientMessageId = createClientMessageId();
      const optimisticMessage: Message = {
        id: clientMessageId,
        chat_id: chatId,
        sender_id: currentUserId,
        content,
        message_type: 'text',
        created_at: new Date().toISOString(),
        client_message_id: clientMessageId,
        delivery_status: 'pending',
      };

      setMessages((prev) => mergeMessage(prev, optimisticMessage));
      updateChatPreview(optimisticMessage);
      setAutoScrollToken((value) => value + 1);
      void persistOutgoingMessage(optimisticMessage);
    },
    [chatId, currentUserId, persistOutgoingMessage, updateChatPreview],
  );

  const handleRetryMessage = useCallback(
    (message: Message) => {
      const retryMessage: Message = {
        ...message,
        client_message_id: message.client_message_id ?? createClientMessageId(),
        delivery_status: 'pending',
      };

      setMessages((prev) => mergeMessage(prev, retryMessage));
      setAutoScrollToken((value) => value + 1);
      void persistOutgoingMessage(retryMessage);
    },
    [persistOutgoingMessage],
  );

  const handleAcceptChat = useCallback(async () => {
    if (!token || !chatId || !currentUserId || isAccepting || isRejecting) return;

    setIsAccepting(true);
    try {
      const acceptedChat = await api.chats.accept(token, chatId, currentUserId);
      setChat(acceptedChat);
      setSendError(null);
      showSuccess('Chat request accepted.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Unable to accept chat request.');
    } finally {
      setIsAccepting(false);
    }
  }, [chatId, currentUserId, isAccepting, isRejecting, showError, showSuccess, token]);

  const handleRejectChat = useCallback(async () => {
    if (!token || !chatId || !currentUserId || isAccepting || isRejecting) return;

    setIsRejecting(true);
    try {
      const rejectedChat = await api.chats.reject(token, chatId, currentUserId);
      setChat(rejectedChat);
      setSendError(null);
      showSuccess('Chat request declined.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Unable to decline chat request.');
    } finally {
      setIsRejecting(false);
    }
  }, [chatId, currentUserId, isAccepting, isRejecting, showError, showSuccess, token]);

  const loadOlderMessages = useCallback(async () => {
    const serverMessageCount = messages.filter(
      (message) => message.delivery_status !== 'pending' && message.delivery_status !== 'failed',
    ).length;

    if (!token || !chatId || isLoadingOlder || serverMessageCount >= totalMessages) return;

    setIsLoadingOlder(true);
    try {
      const nextMessages = await api.chats.messages(token, chatId, {
        limit: PAGE_SIZE,
        offset: serverMessageCount,
      });

      setMessages((prev) => {
        const existingIds = new Set(prev.map((message) => message.id));
        const older = nextMessages.data.filter((message) => !existingIds.has(message.id));
        return [...older, ...prev];
      });
      setTotalMessages(nextMessages.total);
    } catch (loadOlderError) {
      const message = loadOlderError instanceof Error ? loadOlderError.message : 'Failed to load older messages';
      setSendError(message);
    } finally {
      setIsLoadingOlder(false);
    }
  }, [chatId, isLoadingOlder, messages, token, totalMessages]);

  useEffect(() => {
    if (!token || !chatId || !currentUserId) return;

    const socket = createChatSocket(token);
    socketRef.current = socket;

    const handleConnect = () => {
      joinChatRoom(socket, chatId);
      void loadThread(false);
    };

    const handleMessageNew = (payload: MessageNewPayload) => {
      if (payload.chatId !== chatId) return;

      const nextMessage = normalizeMessagePayload(payload.message as BackendMessage, chatId);
      setMessages((prev) => mergeMessage(prev, nextMessage));
      updateChatPreview(nextMessage);
      setAutoScrollToken((value) => value + 1);

      if (nextMessage.sender_id !== currentUserId) {
        void markThreadRead();
      }
    };

    const handleReconnectRepair = () => {
      void loadThread(false);
    };

    socket.on('connect', handleConnect);
    socket.on('reconnect', handleReconnectRepair);
    socket.on('message:new', handleMessageNew);
    socket.connect();

    return () => {
      leaveChatRoom(socket, chatId);
      socket.off('connect', handleConnect);
      socket.off('reconnect', handleReconnectRepair);
      socket.off('message:new', handleMessageNew);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [chatId, currentUserId, loadThread, markThreadRead, token, updateChatPreview]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void loadThread(false);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [loadThread]);

  const inputDisabled = chat?.status !== 'active';
  const canAcceptPendingChat = chat?.status === 'pending' && user?.role === 'scout' && chat.scout_id === currentUserId;
  const emptyTitle =
    chat?.status === 'pending'
      ? 'Chat request pending'
      : chat?.status === 'rejected'
        ? 'Chat request declined'
        : 'No messages yet';
  const emptySubtitle =
    chat?.status === 'pending'
      ? 'Messages can be sent after the request is accepted'
      : chat?.status === 'rejected'
        ? 'This request was declined, so messages are disabled'
        : 'Start the conversation';
  const serverMessageCount = messages.filter(
    (message) => message.delivery_status !== 'pending' && message.delivery_status !== 'failed',
  ).length;
  const hasOlderMessages = serverMessageCount < totalMessages;

  // TODO: Fix ios slow KB animation & persisting text when autocorrected
  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior="padding"
      keyboardVerticalOffset={Platform.OS === 'ios' ? -24 : 0}
    >
      {isLoading ? (
        <View style={styles.messageSkeletonWrap}>
          <ListSkeleton count={8} lines={2} avatarSize={34} />
        </View>
      ) : error ? (
        <View style={styles.centerState}>
          <ErrorState title="Unable to load chat" message={error} />
        </View>
      ) : (
        <>
          {sendError ? <Text style={[styles.sendError, { color: theme.destructive }]}>{sendError}</Text> : null}
          {canAcceptPendingChat ? (
            <View style={[styles.pendingBanner, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.pendingTextWrap}>
                <Text style={[styles.pendingTitle, { color: theme.text }]}>Player request pending</Text>
                <Text style={[styles.pendingSubtitle, { color: theme.mutedForeground }]}>
                  Accept this request before messaging.
                </Text>
              </View>
              <View style={styles.pendingActions}>
                <TouchableOpacity
                  style={[styles.rejectButton, { borderColor: theme.destructive }]}
                  activeOpacity={0.75}
                  disabled={isAccepting || isRejecting}
                  onPress={handleRejectChat}
                >
                  <Text style={[styles.rejectButtonText, { color: theme.destructive }]}>
                    {isRejecting ? 'Declining...' : 'Decline'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.acceptButton, { backgroundColor: theme.brand }]}
                  activeOpacity={0.75}
                  disabled={isAccepting || isRejecting}
                  onPress={handleAcceptChat}
                >
                  <Text style={[styles.acceptButtonText, { color: theme.brandForeground }]}>
                    {isAccepting ? 'Accepting...' : 'Accept'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
          <MessageList
            messages={messages}
            currentUserId={currentUserId}
            autoScrollToken={autoScrollToken}
            onRetryMessage={handleRetryMessage}
            ListHeaderComponent={
              hasOlderMessages ? (
                <TouchableOpacity
                  style={[styles.loadOlderButton, { borderColor: theme.border }]}
                  onPress={() => void loadOlderMessages()}
                  disabled={isLoadingOlder}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.loadOlderText, { color: theme.mutedForeground }]}>
                    {isLoadingOlder ? 'Loading...' : 'Load earlier messages'}
                  </Text>
                </TouchableOpacity>
              ) : null
            }
            ListEmptyComponent={
              <EmptyState icon="chatbubble-ellipses-outline" title={emptyTitle} message={emptySubtitle} compact />
            }
          />
          <MessageInput onSendMessage={handleSendMessage} disabled={inputDisabled} />
        </>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  messageSkeletonWrap: {
    flex: 1,
    paddingTop: 12,
  },
  sendError: {
    fontSize: 13,
    paddingHorizontal: 16,
    paddingTop: 8,
    textAlign: 'center',
  },
  loadOlderButton: {
    alignSelf: 'center',
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  loadOlderText: {
    fontSize: 13,
    fontWeight: '500',
  },
  pendingBanner: {
    marginHorizontal: 12,
    marginTop: 8,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pendingTextWrap: {
    flex: 1,
  },
  pendingTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  pendingSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  pendingActions: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  acceptButton: {
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minWidth: 80,
    alignItems: 'center',
  },
  acceptButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  rejectButton: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 86,
    alignItems: 'center',
  },
  rejectButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
