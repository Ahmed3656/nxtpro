import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useRouter } from 'expo-router';

import { EmptyState, ErrorState, ListSkeleton } from '@/components';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/contexts/NotificationsContext';
import { useThemeColor } from '@/hooks/useThemeColor';
import { api } from '@/lib';
import type { NotificationResponse } from '@/types';

import { NotificationItem } from './components/NotificationItem';

const NOTIFICATION_LIMIT = 50;

function formatRelativeTime(value: string): string {
  const createdAt = new Date(value).getTime();
  if (Number.isNaN(createdAt)) return '';

  const diffSeconds = Math.max(0, Math.floor((Date.now() - createdAt) / 1000));
  if (diffSeconds < 60) return 'Just now';

  const units: Record<string, number> = {
    year: 31536000,
    month: 2592000,
    week: 604800,
    day: 86400,
    hour: 3600,
    minute: 60,
  };
  const match = Object.entries(units).find(([, seconds]) => diffSeconds >= seconds);
  if (!match) return 'Just now';

  const [unit, seconds] = match;
  const amount = Math.floor(diffSeconds / seconds);
  return `${amount} ${unit}${amount === 1 ? '' : 's'} ago`;
}

export default function NotificationsPage() {
  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const borderColor = useThemeColor({}, 'border');
  const router = useRouter();
  const { token, user, isLoading: isAuthLoading } = useAuth();
  const { decrementUnreadCount, clearUnreadCount, refreshUnreadCount } = useNotifications();

  const [notifications, setNotifications] = useState<NotificationResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isClearingAll, setIsClearingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(
    async (refresh = false) => {
      if (isAuthLoading) return;

      if (!token) {
        setNotifications([]);
        setError('Please sign in to view notifications.');
        setIsLoading(false);
        setIsRefreshing(false);
        return;
      }

      try {
        if (refresh) {
          setIsRefreshing(true);
        } else {
          setIsLoading(true);
        }

        const data = await api.notifications.list(token, { limit: NOTIFICATION_LIMIT, offset: 0 });
        setNotifications(data);
        void refreshUnreadCount();
        setError(null);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load notifications';
        setError(message);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [isAuthLoading, refreshUnreadCount, token],
  );

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const markNotificationAsRead = useCallback(
    async (id: string) => {
      if (!token) return;

      const previous = notifications;
      setNotifications((current) => current.map((n) => (n.id === id ? { ...n, read: true, readAt: new Date().toISOString() } : n)));

      try {
        await api.notifications.markRead(token, id);
        decrementUnreadCount();
      } catch (err) {
        setNotifications(previous);
        const message = err instanceof Error ? err.message : 'Failed to mark notification as read';
        setError(message);
      }
    },
    [decrementUnreadCount, notifications, token],
  );

  const handleMarkAllAsRead = useCallback(async () => {
    if (!token) return;

    const previous = notifications;
    const now = new Date().toISOString();
    setNotifications((current) => current.map((n) => ({ ...n, read: true, readAt: n.readAt ?? now })));

    try {
      await api.notifications.markAllRead(token);
      clearUnreadCount();
      setError(null);
    } catch (err) {
      setNotifications(previous);
      const message = err instanceof Error ? err.message : 'Failed to mark notifications as read';
      setError(message);
    }
  }, [clearUnreadCount, notifications, token]);

  const deleteNotification = useCallback(
    async (id: string) => {
      if (!token) return;

      const previous = notifications;
      const deleted = previous.find((n) => n.id === id);
      setNotifications((current) => current.filter((n) => n.id !== id));

      try {
        await api.notifications.delete(token, id);
        if (deleted && !deleted.read) {
          decrementUnreadCount();
        }
        setError(null);
      } catch (err) {
        setNotifications(previous);
        const message = err instanceof Error ? err.message : 'Failed to delete notification';
        setError(message);
      }
    },
    [decrementUnreadCount, notifications, token],
  );

  const clearAllNotifications = useCallback(async () => {
    if (!token || isClearingAll) return;

    const previous = notifications;
    setIsClearingAll(true);
    setNotifications([]);

    try {
      await api.notifications.clearAll(token);
      clearUnreadCount();
      setError(null);
    } catch (err) {
      setNotifications(previous);
      const message = err instanceof Error ? err.message : 'Failed to clear notifications';
      setError(message);
    } finally {
      setIsClearingAll(false);
    }
  }, [clearUnreadCount, isClearingAll, notifications, token]);

  const handleClearAll = useCallback(() => {
    Alert.alert('Clear notifications?', 'This removes all notifications from this page.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear all',
        style: 'destructive',
        onPress: () => void clearAllNotifications(),
      },
    ]);
  }, [clearAllNotifications]);

  const handleNotificationPress = async (notification: NotificationResponse) => {
    if (!notification.read) {
      await markNotificationAsRead(notification.id);
    }

    const referenceId = notification.referenceId;

    if ((notification.backendType === 'like' || notification.backendType === 'comment') && referenceId) {
      router.push({
        pathname: '/post/[id]',
        params: {
          id: referenceId,
        },
      });
    } else if (notification.backendType === 'message' && referenceId) {
      router.push({
        pathname: '/chats/[id]',
        params: {
          id: referenceId,
        },
      });
    } else if (notification.backendType === 'connection_request' && referenceId) {
      router.push({
        pathname: '/profile/[id]' as any,
        params: {
          id: referenceId,
        },
      });
    } else if (notification.backendType === 'verification') {
      const profileId = referenceId ?? user?.id;
      if (!profileId) return;

      router.push({
        pathname: '/profile/[id]' as any,
        params: {
          id: profileId,
        },
      });
    } else if (notification.backendType === 'new_event' && referenceId) {
      router.push({
        pathname: '/events/[id]' as any,
        params: {
          id: referenceId,
        },
      });
    }
  };

  const unreadCount = useMemo(() => notifications.filter((n) => !n.read).length, [notifications]);

  const showLoading = isLoading || isAuthLoading;

  return (
    <View style={[styles.container, { backgroundColor }]}>
      {notifications.length > 0 && (
        <View style={styles.actions}>
          {unreadCount > 0 ? (
            <TouchableOpacity
              style={[styles.actionButton, { borderColor: borderColor }]}
              activeOpacity={0.75}
              onPress={handleMarkAllAsRead}
            >
              <Text style={[styles.actionButtonText, { color: textColor }]}>Mark all as read</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={[styles.actionButton, { borderColor: borderColor }, isClearingAll && styles.disabledButton]}
            activeOpacity={0.75}
            onPress={handleClearAll}
            disabled={isClearingAll}
          >
            <Text style={[styles.actionButtonText, { color: textColor }]}>Clear all</Text>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView
        style={styles.list}
        contentContainerStyle={[styles.listContent, !showLoading && (error || notifications.length === 0) && styles.centerContent]}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={() => void loadNotifications(true)} />}
      >
        {showLoading ? (
          <ListSkeleton count={7} lines={2} avatarSize={44} />
        ) : error ? (
          <ErrorState
            title="Unable to load notifications"
            message={error}
            actionLabel="Try again"
            onAction={() => void loadNotifications()}
          />
        ) : notifications.length > 0 ? (
          notifications.map((n) => (
            <NotificationItem
              key={n.id}
              id={n.id}
              type={n.displayType}
              title={n.title}
              description={n.description}
              timestamp={formatRelativeTime(n.createdAt)}
              read={n.read}
              onMarkRead={(id) => void markNotificationAsRead(id)}
              onDelete={(id) => void deleteNotification(id)}
              onPress={() => void handleNotificationPress(n)}
            />
          ))
        ) : (
          <EmptyState
            icon="notifications-outline"
            title="No notifications yet"
            message={`When scouts connect with you or engage with your posts, you'll see them here`}
          />
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 16,
    justifyContent: 'flex-end',
  },
  actionButton: {
    minHeight: 36,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  actionButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.5,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  centerContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
});
