import { useCallback } from 'react';

import { useRouter } from 'expo-router';

import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { api } from '@/lib/api';
import type { Chat } from '@/types';

type ContactTarget = {
  userId?: string | null;
  role?: string | null;
  initialMessage?: string | null;
};

function isSupportedContact(currentRole?: string | null, targetRole?: string | null): boolean {
  return (currentRole === 'scout' && targetRole === 'player') || (currentRole === 'player' && targetRole === 'scout');
}

export function contactLabel(params: {
  currentUserId?: string | null;
  currentRole?: string | null;
  targetUserId?: string | null;
  targetRole?: string | null;
  chatStatus?: Chat['status'] | null;
}): string {
  if (!params.currentUserId || !params.targetUserId || params.currentUserId === params.targetUserId) {
    return 'Unavailable';
  }

  if (!isSupportedContact(params.currentRole, params.targetRole)) {
    return 'Unavailable';
  }

  if (params.chatStatus === 'active') return 'Open Chat';
  if (params.chatStatus === 'pending') return 'Requested';
  if (params.chatStatus === 'rejected') return 'Request Declined';

  return 'Contact';
}

export function useContactActions() {
  const router = useRouter();
  const { token, user } = useAuth();
  const { error: showError, info: showInfo, success: showSuccess } = useToast();

  const openChat = useCallback(
    (chat: Chat) => {
      router.push({
        pathname: '/chats/[id]',
        params: {
          id: chat.id,
          participantName: chat.other_user.name,
          participantPosition: chat.other_user.position ?? chat.other_user.role,
          participantAvatar: chat.other_user.avatar ?? '',
          participantRole: chat.other_user.role,
        },
      });
    },
    [router],
  );

  const startContact = useCallback(
    async (target: ContactTarget): Promise<Chat | null> => {
      const targetUserId = target.userId?.trim();
      const targetRole = target.role?.trim().toLowerCase();

      if (!token || !user?.id) {
        showInfo('Please sign in before contacting another user.');
        return null;
      }

      if (!targetUserId) {
        showError('This profile is missing a contact id.');
        return null;
      }

      if (targetUserId === user.id) {
        showInfo('Contact is unavailable on your own profile.');
        return null;
      }

      if (!isSupportedContact(user.role, targetRole)) {
        showInfo('Contact is unavailable for these roles.');
        return null;
      }

      try {
        const initialMessage = target.initialMessage?.trim();
        const body =
          user.role === 'scout'
            ? { playerId: targetUserId }
            : { scoutId: targetUserId, initialMessage: initialMessage || undefined };
        let chat = await api.chats.start(token, body, user.id);

        if (user.role === 'scout' && targetRole === 'player' && chat.status === 'pending') {
          chat = await api.chats.accept(token, chat.id, user.id);
        }

        if (chat.status === 'pending') {
          showInfo('Your request is pending scout approval.', 'Request sent');
        } else if (chat.status === 'rejected') {
          showInfo('This chat request was declined.', 'Request declined');
        } else {
          showSuccess('Opening the existing chat.', 'Contact ready');
        }

        openChat(chat);
        return chat;
      } catch (err) {
        showError(err instanceof Error ? err.message : 'Unable to start chat.');
        return null;
      }
    },
    [openChat, showError, showInfo, showSuccess, token, user?.id, user?.role],
  );

  return {
    currentUser: user,
    isSupportedContact,
    openChat,
    startContact,
  };
}
