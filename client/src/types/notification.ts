export type BackendNotificationType =
  | 'like'
  | 'comment'
  | 'message'
  | 'connection_request'
  | 'verification'
  | 'marketing'
  | 'new_event';

export type NotificationDisplayType = 'like' | 'comment' | 'connection' | 'verification' | 'message' | 'event' | 'marketing';

export interface BackendNotification {
  id: string;
  title: string;
  message: string;
  type: BackendNotificationType;
  referenceId: string | null;
  readAt: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface NotificationListParams {
  limit?: number;
  offset?: number;
}

export interface NotificationResponse {
  id: string;
  title: string;
  description: string;
  backendType: BackendNotificationType;
  displayType: NotificationDisplayType;
  referenceId: string | null;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}
