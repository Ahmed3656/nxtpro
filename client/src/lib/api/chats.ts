import type { Chat, ChatStatus, Message, MessageType, User } from '@/types';
import { resolveAvatarUrl, resolveBackendMediaUrl } from '@/lib/mediaUrls';

import type { ApiRequest } from './core';

type BackendUser = {
  id: string;
  email?: string;
  name?: string;
  fullName?: string;
  role?: User['role'];
  position?: string;
  avatar?: string;
  profilePictureUrl?: string | null;
  profile_picture_url?: string | null;
  playerProfile?: {
    fullName?: string | null;
    full_name?: string | null;
    position?: string | null;
    profilePictureUrl?: string | null;
    profile_picture_url?: string | null;
  } | null;
  scoutProfile?: {
    fullName?: string | null;
    full_name?: string | null;
    organization?: string | null;
    profilePictureUrl?: string | null;
    profile_picture_url?: string | null;
  } | null;
};

type BackendParticipant = {
  id: string;
  unreadCount?: number;
  status?: ChatStatus;
  notificationsMuted?: boolean;
  clearedAt?: string | null;
  user?: BackendUser;
};

export type BackendChat = {
  id: string;
  status: ChatStatus;
  scout?: BackendUser | null;
  player?: BackendUser | null;
  participants?: BackendParticipant[];
  unreadCount?: number;
  lastMessageAt?: string | null;
  lastMessagePreview?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type BackendMessage = {
  id: string;
  chat?: { id: string } | null;
  chatId?: string;
  sender?: BackendUser | null;
  senderId?: string;
  content: string;
  messageType?: MessageType;
  attachmentUrl?: string | null;
  readAt?: string | null;
  createdAt?: string;
  clientMessageId?: string;
};

type BackendMessagesResponse = {
  data: BackendMessage[];
  total: number;
};

type MessageListParams = {
  limit?: number;
  offset?: number;
};

export type StartChatBody = {
  playerId?: string;
  scoutId?: string;
  initialMessage?: string;
};

export type SendMessageBody = {
  content: string;
  messageType?: MessageType;
  attachmentUrl?: string;
  clientMessageId?: string;
};

export type ChatReportBody = {
  description?: string;
};

function toQuery(params?: MessageListParams): string {
  const sp = new URLSearchParams();
  if (params?.limit != null) sp.set('limit', String(params.limit));
  if (params?.offset != null) sp.set('offset', String(params.offset));
  const q = sp.toString();
  return q ? `?${q}` : '';
}

function normalizeUser(user: BackendUser | null | undefined): User {
  const profile = user?.playerProfile ?? user?.scoutProfile;
  const name = user?.name ?? user?.fullName ?? profile?.fullName ?? profile?.full_name ?? user?.email ?? 'Unknown user';
  const position =
    user?.position ??
    user?.playerProfile?.position ??
    user?.scoutProfile?.organization ??
    (user?.role === 'scout' ? 'Scout' : user?.role === 'admin' ? 'Admin' : 'Player');

  return {
    id: user?.id ?? '',
    name,
    role: user?.role ?? 'player',
    position: position ?? undefined,
    avatar:
      resolveAvatarUrl(
        user?.avatar ??
          user?.profilePictureUrl ??
          user?.profile_picture_url ??
          profile?.profilePictureUrl ??
          profile?.profile_picture_url,
      ) ?? undefined,
  };
}

function getOtherUser(chat: BackendChat, currentUserId: string): User {
  const relationOther =
    chat.scout?.id === currentUserId
      ? chat.player
      : chat.player?.id === currentUserId
        ? chat.scout
        : chat.participants?.find((participant) => participant.user?.id !== currentUserId)?.user;

  return normalizeUser(relationOther ?? chat.scout ?? chat.player);
}

function getUnreadCount(chat: BackendChat, currentUserId: string): number {
  const participant = chat.participants?.find((item) => item.user?.id === currentUserId);
  return participant?.unreadCount ?? chat.unreadCount ?? 0;
}

function getParticipant(chat: BackendChat, currentUserId: string): BackendParticipant | undefined {
  return chat.participants?.find((item) => item.user?.id === currentUserId);
}

export function normalizeChatPayload(chat: BackendChat, currentUserId: string): Chat {
  const lastMessageAt = chat.lastMessageAt ?? chat.updatedAt ?? chat.createdAt ?? new Date(0).toISOString();

  return {
    id: chat.id,
    scout_id: chat.scout?.id ?? '',
    player_id: chat.player?.id ?? '',
    status: chat.status,
    unread_count: getUnreadCount(chat, currentUserId),
    notifications_muted: getParticipant(chat, currentUserId)?.notificationsMuted ?? false,
    last_message_at: lastMessageAt,
    last_message_preview:
      chat.lastMessagePreview ??
      (chat.status === 'pending'
        ? 'Chat request pending'
        : chat.status === 'rejected'
          ? 'Chat request declined'
          : 'No messages yet'),
    other_user: getOtherUser(chat, currentUserId),
  };
}

export function normalizeMessagePayload(message: BackendMessage, fallbackChatId: string): Message {
  return {
    id: message.id,
    chat_id: message.chat?.id ?? message.chatId ?? fallbackChatId,
    sender_id: message.sender?.id ?? message.senderId ?? '',
    content: message.content,
    message_type: message.messageType ?? 'text',
    attachment_url: resolveBackendMediaUrl(message.attachmentUrl) ?? undefined,
    read_at: message.readAt ?? undefined,
    created_at: message.createdAt ?? new Date().toISOString(),
    sender: message.sender ? normalizeUser(message.sender) : undefined,
    client_message_id: message.clientMessageId,
    delivery_status: 'sent',
  };
}

export function createChatsApi(request: ApiRequest) {
  return {
    async list(token: string, currentUserId: string) {
      const chats = await request<BackendChat[]>('/chat', {
        method: 'GET',
        token,
      });
      return chats.map((chat) => normalizeChatPayload(chat, currentUserId));
    },
    async get(token: string, chatId: string, currentUserId: string) {
      const chat = await request<BackendChat>(`/chat/${chatId}`, {
        method: 'GET',
        token,
      });
      return normalizeChatPayload(chat, currentUserId);
    },
    async messages(token: string, chatId: string, params?: MessageListParams) {
      const response = await request<BackendMessagesResponse>(`/chat/${chatId}/messages${toQuery(params)}`, {
        method: 'GET',
        token,
      });
      return {
        ...response,
        data: response.data.map((message) => normalizeMessagePayload(message, chatId)),
      };
    },
    async sendMessage(token: string, chatId: string, body: SendMessageBody) {
      const message = await request<BackendMessage>(`/chat/${chatId}/message`, {
        method: 'POST',
        token,
        body: JSON.stringify(body),
      });
      return normalizeMessagePayload(message, chatId);
    },
    async start(token: string, body: StartChatBody, currentUserId: string) {
      const chat = await request<BackendChat>('/chat/start', {
        method: 'POST',
        token,
        body: JSON.stringify(body),
      });
      return normalizeChatPayload(chat, currentUserId);
    },
    async accept(token: string, chatId: string, currentUserId: string) {
      const chat = await request<BackendChat>(`/chat/${chatId}/accept`, {
        method: 'PATCH',
        token,
      });
      return normalizeChatPayload(chat, currentUserId);
    },
    async reject(token: string, chatId: string, currentUserId: string) {
      const chat = await request<BackendChat>(`/chat/${chatId}/reject`, {
        method: 'PATCH',
        token,
      });
      return normalizeChatPayload(chat, currentUserId);
    },
    markRead(token: string, chatId: string) {
      return request<{ success: true }>(`/chat/${chatId}/read`, {
        method: 'POST',
        token,
      });
    },
    archive(token: string, chatId: string) {
      return request<BackendParticipant>(`/chat/${chatId}/archive`, {
        method: 'PATCH',
        token,
      });
    },
    block(token: string, chatId: string) {
      return request<BackendParticipant>(`/chat/${chatId}/block`, {
        method: 'PATCH',
        token,
      });
    },
    mute(token: string, chatId: string, muted: boolean) {
      return request<BackendParticipant>(`/chat/${chatId}/mute`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ muted }),
      });
    },
    clear(token: string, chatId: string) {
      return request<{ success: true }>(`/chat/${chatId}/clear`, {
        method: 'POST',
        token,
      });
    },
    report(token: string, chatId: string, body: ChatReportBody) {
      return request<{ id: string }>(`/chat/${chatId}/report`, {
        method: 'POST',
        token,
        body: JSON.stringify(body),
      });
    },
    async media(token: string, chatId: string) {
      const messages = await request<BackendMessage[]>(`/chat/${chatId}/media`, {
        method: 'GET',
        token,
      });
      return messages.map((message) => normalizeMessagePayload(message, chatId));
    },
  };
}
