import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';
import type { NotificationDisplayType } from '@/types';

interface NotificationItemProps {
  id: string;
  type: NotificationDisplayType;
  title: string;
  description: string;
  timestamp: string;
  read: boolean;
  onMarkRead?: (id: string) => void;
  onDelete?: (id: string) => void;
  onPress?: () => void;
}

export function NotificationItem({
  id,
  type,
  title,
  description,
  timestamp,
  read,
  onMarkRead,
  onDelete,
  onPress,
}: NotificationItemProps) {
  const textColor = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');
  const destructive = useThemeColor({}, 'destructive');
  const mutedForeground = useThemeColor({}, 'mutedForeground');

  const typeConfig: Record<string, { icon: keyof typeof Ionicons.glyphMap; color: string; bg: string }> = {
    like: { icon: 'heart', color: destructive, bg: destructive + '1A' },
    comment: { icon: 'chatbubble-outline', color: '#3b82f6', bg: 'rgba(59,130,246,0.1)' },
    connection: { icon: 'person-add-outline', color: brand, bg: brand + '1A' },
    verification: { icon: 'trophy-outline', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)' },
    message: { icon: 'notifications-outline', color: '#a855f7', bg: 'rgba(168,85,247,0.1)' },
    event: { icon: 'calendar-outline', color: textSecondary, bg: muted },
    marketing: { icon: 'megaphone-outline', color: brand, bg: brand + '1A' },
  };

  const config = typeConfig[type] ?? typeConfig.event;

  return (
    <Pressable
      style={[styles.container, { borderColor: border }, !read && { backgroundColor: muted }]}
      onPress={onPress}
    >
      <View style={styles.row}>
        <View style={[styles.iconWrapper, { backgroundColor: config.bg }]}>
          <Ionicons name={config.icon} color={config.color} size={20} />
        </View>

        <View style={styles.flex1}>
          <Text style={[styles.title, { color: textColor }, !read && styles.unreadTitle]}>{title}</Text>
          <Text style={[styles.description, { color: textSecondary }]}>{description}</Text>
          <Text style={[styles.timestamp, { color: mutedForeground }]}>{timestamp}</Text>
        </View>

        <View style={styles.actions}>
          {!read && onMarkRead ? (
            <Pressable
              onPress={(event) => {
                event.stopPropagation();
                onMarkRead(id);
              }}
              style={styles.iconButton}
              accessibilityRole="button"
              accessibilityLabel="Mark notification as read"
            >
              <Ionicons name="checkmark-done-outline" size={18} color={textSecondary} />
            </Pressable>
          ) : null}

          {onDelete ? (
            <Pressable
              onPress={(event) => {
                event.stopPropagation();
                onDelete(id);
              }}
              style={styles.iconButton}
              accessibilityRole="button"
              accessibilityLabel="Delete notification"
            >
              <Ionicons name="trash-outline" size={18} color={textSecondary} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  iconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 999,
    justifyContent: 'center',
    alignItems: 'center',
  },
  flex1: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
  },
  unreadTitle: {
    fontWeight: '700',
  },
  description: {
    marginTop: 4,
    fontSize: 14,
  },
  timestamp: {
    marginTop: 6,
    fontSize: 12,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconButton: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
