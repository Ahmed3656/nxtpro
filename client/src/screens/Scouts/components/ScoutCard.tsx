import { useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';

import { RequestMessageModal } from '@/components/RequestMessageModal';
import { contactLabel, useContactActions } from '@/hooks/useContactActions';
import { useThemeColor } from '@/hooks/useThemeColor';
import type { Chat } from '@/types';

interface ScoutCardProps {
  scout: {
    id: string;
    name: string;
    avatarUrl?: string | null;
    organization: string;
    location: string;
    specialization: string[];
    playersDiscovered: number;
    successRate: number;
    verified: boolean;
  };
}

export function ScoutCard({ scout }: ScoutCardProps) {
  const router = useRouter();
  const { currentUser, startContact } = useContactActions();
  const cardBackground = useThemeColor({}, 'card');
  const textColor = useThemeColor({}, 'text');
  const mutedTextColor = useThemeColor({}, 'textSecondary');
  const borderColor = useThemeColor({}, 'border');
  const brandColor = useThemeColor({}, 'brand');
  const brandForeground = useThemeColor({}, 'brandForeground');
  const successColor = useThemeColor({}, 'success');
  const secondaryBg = useThemeColor({}, 'secondary');

  const [isContacting, setIsContacting] = useState(false);
  const [chatStatus, setChatStatus] = useState<Chat['status'] | null>(null);
  const [requestMessageVisible, setRequestMessageVisible] = useState(false);
  const label = contactLabel({
    currentUserId: currentUser?.id,
    currentRole: currentUser?.role,
    targetUserId: scout.id,
    targetRole: 'scout',
    chatStatus,
  });
  const isOwnProfile = currentUser?.id === scout.id;
  const canContact = !isOwnProfile && (label === 'Contact' || label === 'Open Chat');

  const handleContact = async () => {
    if (isContacting || !canContact) return;

    if (currentUser?.role === 'player') {
      setRequestMessageVisible(true);
      return;
    }

    setIsContacting(true);
    try {
      const chat = await startContact({ userId: scout.id, role: 'scout' });
      if (chat) {
        setChatStatus(chat.status);
      }
    } finally {
      setIsContacting(false);
    }
  };

  const handleSubmitRequestMessage = async (initialMessage?: string) => {
    if (isContacting || !canContact) return;

    setIsContacting(true);
    try {
      const chat = await startContact({ userId: scout.id, role: 'scout', initialMessage });
      if (chat) {
        setChatStatus(chat.status);
        setRequestMessageVisible(false);
      }
    } finally {
      setIsContacting(false);
    }
  };

  return (
    <>
      <RequestMessageModal
        visible={requestMessageVisible}
        recipientName={scout.name}
        isSubmitting={isContacting}
        onCancel={() => setRequestMessageVisible(false)}
        onSubmit={(message) => void handleSubmitRequestMessage(message)}
      />
      <TouchableOpacity
        style={[
          styles.card,
          {
            backgroundColor: cardBackground,
            borderColor: borderColor,
          },
        ]}
        activeOpacity={0.7}
        onPress={() => router.push(`/scout/${scout.id}`)}
      >
      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.avatar, { backgroundColor: brandColor + '20' }]}>
          {scout.avatarUrl ? (
            <Image source={{ uri: scout.avatarUrl }} style={styles.avatarImage} resizeMode="cover" />
          ) : (
            <Text style={[styles.avatarText, { color: brandColor }]}>{scout.name.charAt(0)}</Text>
          )}
        </View>

        <View style={styles.headerInfo}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, { color: textColor }]} numberOfLines={1}>
              {scout.name}
            </Text>
            {scout.verified && <Ionicons name="checkmark-circle" size={16} color={brandColor} />}
          </View>

          <Text style={[styles.organization, { color: mutedTextColor }]} numberOfLines={1}>
            {scout.organization}
          </Text>

          <View style={styles.locationRow}>
            <Ionicons name="location-sharp" size={12} color={mutedTextColor} />
            <Text style={[styles.location, { color: mutedTextColor }]} numberOfLines={1}>
              {scout.location}
            </Text>
          </View>
        </View>
      </View>

      {/* Specializations */}
      <View style={styles.specializations}>
        {scout.specialization.map((spec, index) => (
          <View key={index} style={[styles.badge, { backgroundColor: secondaryBg }]}>
            <Text style={[styles.badgeText, { color: textColor }]}>{spec}</Text>
          </View>
        ))}
      </View>

      {/* Stats */}
      <View style={styles.stats}>
        <View style={[styles.statBox, { backgroundColor: secondaryBg }]}>
          <Ionicons name="people" size={16} color={mutedTextColor} />
          <Text style={[styles.statValue, { color: textColor }]}>{scout.playersDiscovered}</Text>
          <Text style={[styles.statLabel, { color: mutedTextColor }]}>Discovered</Text>
        </View>

        <View style={[styles.statBox, { backgroundColor: secondaryBg }]}>
          <Ionicons name="trending-up" size={16} color={successColor} />
          <Text style={[styles.statValue, { color: textColor }]}>{scout.successRate}%</Text>
          <Text style={[styles.statLabel, { color: mutedTextColor }]}>Success Rate</Text>
        </View>
      </View>

      {!isOwnProfile ? (
        <TouchableOpacity
          style={[
            styles.contactButton,
            {
              backgroundColor: canContact ? brandColor : secondaryBg,
              borderColor: borderColor,
              borderWidth: canContact ? 0 : 1,
            },
          ]}
          activeOpacity={0.8}
          disabled={isContacting || !canContact}
          onPress={handleContact}
        >
          <Ionicons name="mail" size={16} color={canContact ? brandForeground : mutedTextColor} />
          <Text style={[styles.contactButtonText, { color: canContact ? brandForeground : mutedTextColor }]}>
            {isContacting ? 'Opening...' : label === 'Contact' ? 'Contact Scout' : label}
          </Text>
        </TouchableOpacity>
      ) : null}
      </TouchableOpacity>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  headerInfo: {
    flex: 1,
    gap: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
  },
  organization: {
    fontSize: 14,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  location: {
    fontSize: 12,
    flex: 1,
  },
  specializations: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  badge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '500',
  },
  stats: {
    flexDirection: 'row',
    gap: 8,
  },
  statBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '600',
  },
  statLabel: {
    fontSize: 12,
  },
  contactButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  contactButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
