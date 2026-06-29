import { useEffect, useMemo, useState } from 'react';
import { User } from '@/types';

import {
  Slot,
  useGlobalSearchParams,
  useLocalSearchParams,
  useRouter,
  useSegments,
} from 'expo-router';

import { ChatHeader, Header } from '@/components';
import { useAuth } from '@/contexts/AuthContext';
import { useColorScheme } from '@/hooks/useColorScheme';
import { api } from '@/lib/api';

function isUserRole(role: string | undefined): role is User['role'] {
  return role === 'player' || role === 'scout' || role === 'admin';
}

type RouteParam = string | string[] | undefined;

function firstParam(value: RouteParam): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function isConcreteRouteParam(value: RouteParam): value is string {
  const param = firstParam(value);
  return Boolean(param && !param.startsWith('[') && !param.endsWith(']'));
}

function getConcreteParam(...values: RouteParam[]): string | undefined {
  return values.map(firstParam).find((value) => isConcreteRouteParam(value));
}

function getDisplayParam(...values: RouteParam[]): string | undefined {
  return values.map(firstParam).find((value) => Boolean(value));
}

export default function ChatsLayout() {
  const colorScheme = useColorScheme();
  const theme = colorScheme ?? 'light';
  const segments = useSegments();
  const router = useRouter();
  const localParams = useLocalSearchParams<{
    id?: string;
    participantName?: string;
    participantPosition?: string;
    participantAvatar?: string;
    participantRole?: string;
  }>();
  const globalParams = useGlobalSearchParams<{
    id?: string;
    participantName?: string;
    participantPosition?: string;
    participantAvatar?: string;
    participantRole?: string;
  }>();
  const { token, user, isLoading: isAuthLoading } = useAuth();

  const [chatParticipant, setChatParticipant] = useState<User>();
  const lastSegment = segments[segments.length - 1] as string;

  const isInChatList = lastSegment === 'chats' || !lastSegment;
  const isInSettings = lastSegment === 'settings';
  const isInConversation = !isInChatList && !isInSettings && segments.some((seg) => seg === 'chats');
  const chatId = isInConversation ? getConcreteParam(localParams.id, globalParams.id) : undefined;
  const routeParticipantName = getDisplayParam(localParams.participantName, globalParams.participantName);
  const routeParticipantPosition = getDisplayParam(localParams.participantPosition, globalParams.participantPosition);
  const routeParticipantAvatar = getDisplayParam(localParams.participantAvatar, globalParams.participantAvatar);
  const routeParticipantRole = getDisplayParam(localParams.participantRole, globalParams.participantRole);
  const routeParticipant = useMemo(
    () =>
      chatId && routeParticipantName
        ? {
            id: chatId,
            name: routeParticipantName,
            role: isUserRole(routeParticipantRole) ? routeParticipantRole : 'player',
            position: routeParticipantPosition,
            avatar: routeParticipantAvatar,
          }
        : undefined,
    [chatId, routeParticipantAvatar, routeParticipantName, routeParticipantPosition, routeParticipantRole],
  );
  const headerParticipant = chatParticipant ?? routeParticipant;

  useEffect(() => {
    let isMounted = true;

    if (!isInConversation || !chatId) {
      setChatParticipant(undefined);
      return () => {
        isMounted = false;
      };
    }

    if (routeParticipant) {
      setChatParticipant(routeParticipant);
    }

    if (isAuthLoading || !token || !user?.id) {
      return () => {
        isMounted = false;
      };
    }

    const loadChatParticipant = async () => {
      try {
        const chat = await api.chats.get(token, chatId, user.id);
        if (isMounted) {
          setChatParticipant(chat.other_user);
        }
      } catch {
        if (isMounted && !routeParticipantName) {
          setChatParticipant({
            id: chatId,
            name: 'Chat',
            role: 'player',
          });
        }
      }
    };

    void loadChatParticipant();

    return () => {
      isMounted = false;
    };
  }, [
    chatId,
    isAuthLoading,
    isInConversation,
    routeParticipant,
    routeParticipantName,
    token,
    user?.id,
  ]);

  const handleChatHeaderPress = () => {
    if (chatId) {
      router.push({
        pathname: `/chats/[id]/settings`,
        params: {
          id: chatId,
          participantName: chatParticipant?.name,
          participantPosition: chatParticipant?.position,
          participantAvatar: chatParticipant?.avatar,
        },
      });
    }
  };

  return (
    <>
      {isInConversation && headerParticipant ? (
        <ChatHeader theme={theme} chatParticipant={headerParticipant} onChatHeaderPress={handleChatHeaderPress} />
      ) : (
        <Header
          theme={theme}
          title={isInSettings ? 'Chat Settings' : isInChatList ? 'Chats' : undefined}
          showBack={isInSettings || isInChatList}
        />
      )}
      <Slot />
    </>
  );
}
