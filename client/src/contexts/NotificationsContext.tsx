import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { createChatSocket, NotificationNewPayload } from '@/lib/chatSocket';
import { api } from '@/lib/api';
import { normalizeNotificationPayload } from '@/lib/api/notifications';
import type { BackendNotification } from '@/types';

interface NotificationsContextValue {
  unreadCount: number;
  refreshUnreadCount: () => Promise<void>;
  decrementUnreadCount: (amount?: number) => void;
  clearUnreadCount: () => void;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

function isBackendNotification(value: unknown): value is BackendNotification {
  return Boolean(
    value &&
      typeof value === 'object' &&
      'id' in value &&
      'title' in value &&
      'message' in value &&
      'type' in value &&
      'createdAt' in value,
  );
}

export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const { token, user, isLoading } = useAuth();
  const toast = useToast();
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshUnreadCount = useCallback(async () => {
    if (!token || !user?.id) {
      setUnreadCount(0);
      return;
    }

    try {
      const count = await api.notifications.unreadCount(token);
      setUnreadCount(count);
    } catch {
      setUnreadCount(0);
    }
  }, [token, user?.id]);

  const decrementUnreadCount = useCallback((amount = 1) => {
    setUnreadCount((current) => Math.max(0, current - amount));
  }, []);

  const clearUnreadCount = useCallback(() => {
    setUnreadCount(0);
  }, []);

  useEffect(() => {
    if (!isLoading) {
      void refreshUnreadCount();
    }
  }, [isLoading, refreshUnreadCount]);

  useEffect(() => {
    if (!token || !user?.id) return;

    const socket = createChatSocket(token);

    const handleNotificationNew = (payload: NotificationNewPayload) => {
      if (!isBackendNotification(payload.notification)) {
        void refreshUnreadCount();
        return;
      }

      const notification = normalizeNotificationPayload(payload.notification);
      if (!notification.read) {
        setUnreadCount((current) => current + 1);
      }

      toast.info(notification.description, notification.title);
    };

    socket.on('notification:new', handleNotificationNew);
    socket.on('connect', () => {
      void refreshUnreadCount();
    });
    socket.connect();

    return () => {
      socket.off('notification:new', handleNotificationNew);
      socket.disconnect();
    };
  }, [refreshUnreadCount, toast, token, user?.id]);

  const value = useMemo<NotificationsContextValue>(
    () => ({
      unreadCount,
      refreshUnreadCount,
      decrementUnreadCount,
      clearUnreadCount,
    }),
    [clearUnreadCount, decrementUnreadCount, refreshUnreadCount, unreadCount],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsContextValue {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationsProvider');
  }
  return context;
}
