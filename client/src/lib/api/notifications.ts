import type {
  BackendNotification,
  BackendNotificationType,
  NotificationDisplayType,
  NotificationListParams,
  NotificationResponse,
} from '@/types';

import type { ApiRequest } from './core';

function toQuery(params?: NotificationListParams): string {
  const sp = new URLSearchParams();
  if (params?.limit != null) sp.set('limit', String(params.limit));
  if (params?.offset != null) sp.set('offset', String(params.offset));
  const q = sp.toString();
  return q ? `?${q}` : '';
}

export function mapNotificationDisplayType(type: BackendNotificationType): NotificationDisplayType {
  switch (type) {
    case 'connection_request':
      return 'connection';
    case 'new_event':
      return 'event';
    case 'marketing':
      return 'marketing';
    default:
      return type;
  }
}

export function normalizeNotificationPayload(notification: BackendNotification): NotificationResponse {
  return {
    id: notification.id,
    title: notification.title,
    description: notification.message,
    backendType: notification.type,
    displayType: mapNotificationDisplayType(notification.type),
    referenceId: notification.referenceId,
    read: Boolean(notification.readAt),
    readAt: notification.readAt,
    createdAt: notification.createdAt,
  };
}

export function createNotificationsApi(request: ApiRequest) {
  return {
    async list(token: string, params?: NotificationListParams) {
      const notifications = await request<BackendNotification[]>(`/notifications${toQuery(params)}`, {
        method: 'GET',
        token,
      });
      return notifications.map(normalizeNotificationPayload);
    },
    async unreadCount(token: string) {
      const response = await request<{ count: number }>('/notifications/unread-count', {
        method: 'GET',
        token,
      });
      return response.count;
    },
    markRead(token: string, notificationId: string) {
      return request<{ affected?: number }>(`/notifications/${notificationId}/read`, {
        method: 'PATCH',
        token,
      });
    },
    markAllRead(token: string) {
      return request<{ affected?: number }>('/notifications/read-all', {
        method: 'PATCH',
        token,
      });
    },
    delete(token: string, notificationId: string) {
      return request<{ affected?: number }>(`/notifications/${notificationId}`, {
        method: 'DELETE',
        token,
      });
    },
    clearAll(token: string) {
      return request<{ affected?: number }>('/notifications', {
        method: 'DELETE',
        token,
      });
    },
    registerDeviceToken(token: string, deviceToken: string) {
      return request<{ message: string }>('/notifications/device', {
        method: 'POST',
        token,
        body: JSON.stringify({ token: deviceToken }),
      });
    },
    removeDeviceToken(token: string, deviceToken: string) {
      return request<{ message: string }>(`/notifications/device/${encodeURIComponent(deviceToken)}`, {
        method: 'DELETE',
        token,
      });
    },
    preferences(token: string) {
      return request<NotificationPreferences>('/notifications/preferences', {
        method: 'GET',
        token,
      });
    },
    updatePreferences(token: string, preferences: Partial<NotificationPreferences>) {
      return request<NotificationPreferences>('/notifications/preferences', {
        method: 'PATCH',
        token,
        body: JSON.stringify(preferences),
      });
    },
  };
}

export interface NotificationPreferences {
  inAppNotifications: boolean;
  emailNotifications: boolean;
  chatRequests: boolean;
  chatMessages: boolean;
  chatAccepted: boolean;
  connections: boolean;
  postEngagement: boolean;
  eventUpdates: boolean;
  verificationUpdates: boolean;
}
