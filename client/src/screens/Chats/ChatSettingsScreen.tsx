import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, useColorScheme, View } from 'react-native';
import type { Chat } from '@/types';

import { useLocalSearchParams, useRouter } from 'expo-router';

import { ErrorState, ListSkeleton } from '@/components';
import { Colors } from '@/constants';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { api } from '@/lib/api';

import { ChatSettingsDanger, ChatSettingsOptions, ChatSettingsProfile } from './components';

function isConcreteRouteParam(value: string | undefined): value is string {
  return Boolean(value && !value.startsWith('[') && !value.endsWith(']'));
}

export function ChatSettingsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id?: string;
    participantName?: string;
    participantPosition?: string;
    participantAvatar?: string;
  }>();
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? 'light'];
  const { token, user, isLoading: isAuthLoading } = useAuth();
  const { error: showError, info: showInfo, success: showSuccess } = useToast();

  const chatId = isConcreteRouteParam(params.id) ? params.id : '';
  const [chat, setChat] = useState<Chat | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSavingMute, setIsSavingMute] = useState(false);
  const [isLoadingMedia, setIsLoadingMedia] = useState(false);
  const [loadingAction, setLoadingAction] = useState<'clear' | 'block' | 'report' | null>(null);

  const participantName = chat?.other_user.name ?? params.participantName ?? 'Chat';
  const participantPosition = chat?.other_user.position ?? params.participantPosition ?? '';
  const participantAvatar = (chat?.other_user.avatar ?? params.participantAvatar) || undefined;

  const loadChat = useCallback(async () => {
    if (isAuthLoading) return;

    if (!chatId || !token || !user?.id) {
      setLoadError('Sign in to manage this chat.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const nextChat = await api.chats.get(token, chatId, user.id);
      setChat(nextChat);
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load chat settings.');
    } finally {
      setIsLoading(false);
    }
  }, [chatId, isAuthLoading, token, user?.id]);

  useEffect(() => {
    void loadChat();
  }, [loadChat]);

  const handleMuteNotifications = async (muted: boolean) => {
    if (!token || !chatId || isSavingMute) return;

    setIsSavingMute(true);
    try {
      await api.chats.mute(token, chatId, muted);
      setChat((prev) => (prev ? { ...prev, notifications_muted: muted } : prev));
      showSuccess(muted ? 'Chat notifications muted.' : 'Chat notifications unmuted.');
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Unable to update chat notifications.');
    } finally {
      setIsSavingMute(false);
    }
  };

  const handleViewProfile = () => {
    const participant = chat?.other_user;
    if (!participant?.id) {
      showError('Profile is unavailable for this chat.');
      return;
    }

    router.push({
      pathname: participant.role === 'scout' ? '/scout/[id]' : '/profile/[id]',
      params: { id: participant.id },
    });
  };

  const handleMediaAndFiles = async () => {
    if (!token || !chatId || isLoadingMedia) return;

    setIsLoadingMedia(true);
    try {
      const media = await api.chats.media(token, chatId);
      if (media.length === 0) {
        showInfo('No shared media or files in this chat yet.', 'Media & Files');
      } else {
        Alert.alert('Media & Files', `${media.length} shared item${media.length === 1 ? '' : 's'} found in this chat.`);
      }
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Unable to load media and files.');
    } finally {
      setIsLoadingMedia(false);
    }
  };

  const handleClearChat = () => {
    Alert.alert('Clear Chat', 'Clear this chat history for your account?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: async () => {
          if (!token || !chatId || loadingAction) return;

          setLoadingAction('clear');
          try {
            await api.chats.clear(token, chatId);
            showSuccess('Chat history cleared.');
          } catch (error) {
            showError(error instanceof Error ? error.message : 'Unable to clear chat.');
          } finally {
            setLoadingAction(null);
          }
        },
      },
    ]);
  };

  const handleBlockUser = () => {
    Alert.alert('Block User', 'Block this user and stop messages in this chat?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block',
        style: 'destructive',
        onPress: async () => {
          if (!token || !chatId || loadingAction) return;

          setLoadingAction('block');
          try {
            await api.chats.block(token, chatId);
            showSuccess('User blocked.');
            router.back();
          } catch (error) {
            showError(error instanceof Error ? error.message : 'Unable to block user.');
          } finally {
            setLoadingAction(null);
          }
        },
      },
    ]);
  };

  const handleReportUser = () => {
    Alert.alert('Report User', 'Send this chat to moderation for review?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Report',
        style: 'destructive',
        onPress: async () => {
          if (!token || !chatId || loadingAction) return;

          setLoadingAction('report');
          try {
            await api.chats.report(token, chatId, {
              description: `Reported ${participantName} from chat settings.`,
            });
            showSuccess('Report submitted.');
          } catch (error) {
            showError(error instanceof Error ? error.message : 'Unable to submit report.');
          } finally {
            setLoadingAction(null);
          }
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {isLoading ? (
        <View style={styles.stateWrap}>
          <ListSkeleton count={4} lines={2} avatarSize={44} />
        </View>
      ) : loadError ? (
        <View style={styles.stateWrap}>
          <ErrorState title="Unable to load chat settings" message={loadError} />
        </View>
      ) : (
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <ChatSettingsProfile
          name={participantName}
          position={participantPosition}
          avatar={participantAvatar}
          disabled={!chat?.other_user.id}
          onViewProfile={handleViewProfile}
        />

        <ChatSettingsOptions
          isMuted={Boolean(chat?.notifications_muted)}
          isSavingMute={isSavingMute}
          isLoadingMedia={isLoadingMedia}
          onMuteNotifications={handleMuteNotifications}
          onMediaAndFiles={handleMediaAndFiles}
        />

        <ChatSettingsDanger
          loadingAction={loadingAction}
          onClearChat={handleClearChat}
          onBlockUser={handleBlockUser}
          onReportUser={handleReportUser}
        />
      </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  stateWrap: {
    flex: 1,
    padding: 16,
  },
});
