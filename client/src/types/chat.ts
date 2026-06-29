import { User } from '.';

export type ChatStatus = 'pending' | 'active' | 'archived' | 'blocked' | 'rejected';
export type MessageType = 'text' | 'image' | 'file' | 'video';
export type MessageDeliveryStatus = 'pending' | 'sent' | 'failed';

export interface Chat {
  id: string;
  scout_id: string;
  player_id: string;
  status: ChatStatus;
  unread_count: number;
  notifications_muted?: boolean;
  last_message_at: string;
  last_message_preview: string;
  other_user: User;
}

export interface ChatParticipant {
  id: string;
  name: string;
  position: string;
  avatar?: string;
}

export interface Message {
  id: string;
  chat_id: string;
  sender_id: string;
  content: string;
  message_type: MessageType;
  attachment_url?: string;
  read_at?: string;
  created_at: string;
  sender?: User;
  client_message_id?: string;
  delivery_status?: MessageDeliveryStatus;
}

export interface ChatListItemProps {
  chat: Chat;
  onPress: (chatId: string) => void;
  isSelected?: boolean;
}

export interface ChatHeaderProps {
  userName: string;
  userPosition?: string;
  onBack: () => void;
  onPhone?: () => void;
  onVideo?: () => void;
  onInfo?: () => void;
}

export interface MessageBubbleProps {
  message: Message;
  prevId: string | null;
  currentUserId: string;
}

export interface ChatInputProps {
  onSendMessage: (content: string) => void;
  disabled?: boolean;
}
