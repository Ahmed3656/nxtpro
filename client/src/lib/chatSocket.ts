import io from 'socket.io-client/dist/socket.io.js';
import type { Socket } from 'socket.io-client';

import { API_BASE } from './api/core';

export type MessageNewPayload = {
  chatId: string;
  message: unknown;
};

export type ChatUpdatedPayload = {
  chatId: string;
  chat?: unknown;
  message?: unknown;
  unreadCount?: number;
};

export type MessagesReadPayload = {
  chatId: string;
  userId: string;
};

export type NotificationNewPayload = {
  notification?: unknown;
};

export type ChatSocket = Socket;

const DEFAULT_NAMESPACE = '/chats';

function getSocketBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_CHAT_SOCKET_URL;
  if (configured) {
    return configured.replace(/\/+$/, '');
  }

  return API_BASE.replace(/\/api\/?$/, '').replace(/\/+$/, '');
}

export function createChatSocket(token: string): ChatSocket {
  return io(`${getSocketBaseUrl()}${DEFAULT_NAMESPACE}`, {
    auth: { token },
    autoConnect: false,
    transports: ['websocket'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5000,
  });
}

export function joinChatRoom(socket: ChatSocket | null, chatId: string): void {
  if (socket?.connected) {
    socket.emit('chat:join', { chatId });
  }
}

export function leaveChatRoom(socket: ChatSocket | null, chatId: string): void {
  if (socket?.connected) {
    socket.emit('chat:leave', { chatId });
  }
}

export function markChatRoomRead(socket: ChatSocket | null, chatId: string): void {
  if (socket?.connected) {
    socket.emit('messages:read', { chatId });
  }
}
