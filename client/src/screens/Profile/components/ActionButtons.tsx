import React, { useState } from 'react';
import { Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';
import { contactLabel, useContactActions } from '@/hooks/useContactActions';
import type { Chat } from '@/types';

interface ActionButtonsProps {
  targetUserId?: string | null;
  targetRole?: 'player' | 'scout';
  isOwnProfile?: boolean;
}

export function ActionButtons({ targetUserId, targetRole = 'player', isOwnProfile = false }: ActionButtonsProps) {
  const router = useRouter();
  const { currentUser, startContact } = useContactActions();
  const brand = useThemeColor({}, 'brand');
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const textColor = useThemeColor({}, 'text');

  const [isContacting, setIsContacting] = useState(false);
  const [chatStatus, setChatStatus] = useState<Chat['status'] | null>(null);
  const label = contactLabel({
    currentUserId: currentUser?.id,
    currentRole: currentUser?.role,
    targetUserId,
    targetRole,
    chatStatus,
  });
  const canContact = !isOwnProfile && (label === 'Contact' || label === 'Open Chat');

  const handleContact = async () => {
    if (isContacting || !canContact) return;
    setIsContacting(true);
    try {
      const chat = await startContact({ userId: targetUserId, role: targetRole });
      if (chat) {
        setChatStatus(chat.status);
      }
    } finally {
      setIsContacting(false);
    }
  };

  const handleBookmark = () => {
    router.push('/bookmarks' as any);
  };

  const handleShare = async () => {
    await Share.share({
      message: targetUserId ? `View this NxtPro profile: /profile/${targetUserId}` : 'View this NxtPro profile',
    });
  };

  const handleSettings = () => {
    router.push('/settings' as any);
  };

  const handleMedia = () => {
    if (!targetUserId) return;
    router.push(`/profile/${targetUserId}/media` as any);
  };

  const actionItems = [
    { key: 'bookmarks', label: 'Bookmarks', icon: 'bookmark-outline' as const, onPress: handleBookmark },
    { key: 'share', label: 'Share', icon: 'share-outline' as const, onPress: handleShare },
    ...(isOwnProfile
      ? [{ key: 'settings', label: 'Settings', icon: 'settings-outline' as const, onPress: handleSettings }]
      : []),
    { key: 'media', label: 'Media', icon: 'images-outline' as const, onPress: handleMedia },
  ];

  return (
    <View style={styles.actions}>
      {!isOwnProfile ? (
        <TouchableOpacity
          style={[styles.primaryAction, { backgroundColor: canContact ? brand : card, borderColor: border }]}
          onPress={handleContact}
          disabled={isContacting || !canContact}
          activeOpacity={0.8}
        >
          <Ionicons name="mail" size={20} color={canContact ? 'white' : mutedForeground} />
          <Text style={[styles.primaryActionText, !canContact && { color: mutedForeground }]}>
            {isContacting ? 'Opening...' : label}
          </Text>
        </TouchableOpacity>
      ) : null}

      <View style={styles.secondaryGrid}>
        {actionItems.map((item) => (
          <TouchableOpacity
            key={item.key}
            style={[styles.secondaryAction, { backgroundColor: card, borderColor: border }]}
            onPress={item.onPress}
            activeOpacity={0.8}
          >
            <Ionicons name={item.icon} size={20} color={brand} />
            <Text style={[styles.secondaryActionText, { color: textColor }]} numberOfLines={1}>
              {item.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: {
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 10,
  },
  primaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  primaryActionText: {
    color: 'white',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  secondaryAction: {
    flexBasis: '48.5%',
    flexGrow: 1,
    minHeight: 62,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  secondaryActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
