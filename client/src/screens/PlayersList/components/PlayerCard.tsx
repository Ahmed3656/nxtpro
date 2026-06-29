import React, { useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { Chat, PlayerWithStats } from '@/types';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';
import { contactLabel, useContactActions } from '@/hooks/useContactActions';
import { calculateAge } from '@/utils';

interface PlayerCardProps {
  player: PlayerWithStats;
  onPress?: () => void;
}

export function PlayerCard({ player, onPress }: PlayerCardProps) {
  const { currentUser, startContact } = useContactActions();
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const brand = useThemeColor({}, 'brand');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');

  const [isContacting, setIsContacting] = useState(false);
  const [chatStatus, setChatStatus] = useState<Chat['status'] | null>(null);
  const age = calculateAge(player.date_of_birth);
  const targetUserId = player.user_id || player.id;
  const label = contactLabel({
    currentUserId: currentUser?.id,
    currentRole: currentUser?.role,
    targetUserId,
    targetRole: 'player',
    chatStatus,
  });
  const isOwnProfile = currentUser?.id === targetUserId;
  const canContact = !isOwnProfile && (label === 'Contact' || label === 'Open Chat');

  const handleContact = async () => {
    if (isContacting || !canContact) return;
    setIsContacting(true);
    try {
      const chat = await startContact({ userId: targetUserId, role: 'player' });
      if (chat) {
        setChatStatus(chat.status);
      }
    } finally {
      setIsContacting(false);
    }
  };

  return (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: card, borderColor: border }]}
      activeOpacity={0.8}
      onPress={onPress}
    >
      <View style={styles.header}>
        <View style={[styles.avatar, { backgroundColor: muted }]}>
          {player.profile_picture_url ? (
            <Image source={{ uri: player.profile_picture_url }} style={styles.avatarImage} resizeMode="cover" />
          ) : (
            <Ionicons name="person" size={28} color={mutedForeground} />
          )}
        </View>
        {player.is_verified && (
          <View style={[styles.verifiedBadge, { backgroundColor: brand }]}>
            <Ionicons name="checkmark" size={10} color="white" />
          </View>
        )}
      </View>

      <View style={styles.info}>
        <View style={styles.nameRow}>
          <Text style={[styles.name, { color: cardForeground }]}>{player.full_name}</Text>
          <View style={styles.ratingBadge}>
            <Ionicons name="star" size={14} color="#fbbf24" />
            <Text style={[styles.ratingValue, { color: cardForeground }]}>
              {player.stats.avg_rating == null ? '-' : player.stats.avg_rating.toFixed(1)}
            </Text>
          </View>
        </View>

        <Text style={[styles.position, { color: mutedForeground }]}>{player.position}</Text>

        <View style={styles.secondaryContainer}>
          {player.secondary_positions.map((pos) => (
            <View key={pos} style={[styles.secondaryBadge, { backgroundColor: muted }]}>
              <Text style={[styles.secondaryText, { color: mutedForeground }]}>{pos}</Text>
            </View>
          ))}
        </View>

        <View style={styles.meta}>
          <View style={styles.metaItem}>
            <Ionicons name="location-outline" size={14} color={mutedForeground} />
            <Text style={[styles.metaText, { color: mutedForeground }]}>
              {player.city}, {player.country}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="calendar-outline" size={14} color={mutedForeground} />
            <Text style={[styles.metaText, { color: mutedForeground }]}>{age} years</Text>
          </View>
        </View>

        <View style={styles.stats}>
          <View style={styles.statBadge}>
            <Text style={[styles.statValue, { color: brand }]}>{player.stats.matches_played}</Text>
            <Text style={[styles.statLabel, { color: mutedForeground }]}>Matches</Text>
          </View>
          <View style={styles.statBadge}>
            <Text style={[styles.statValue, { color: brand }]}>{player.stats.goals}</Text>
            <Text style={[styles.statLabel, { color: mutedForeground }]}>Goals</Text>
          </View>
          <View style={styles.statBadge}>
            <Text style={[styles.statValue, { color: brand }]}>{player.stats.assists}</Text>
            <Text style={[styles.statLabel, { color: mutedForeground }]}>Assists</Text>
          </View>
        </View>
      </View>

      {!isOwnProfile ? (
        <TouchableOpacity
          style={[styles.contactButton, { backgroundColor: muted, opacity: canContact ? 1 : 0.55 }]}
          activeOpacity={0.7}
          disabled={isContacting || !canContact}
          onPress={handleContact}
          accessibilityLabel={isContacting ? 'Opening chat' : label}
        >
          <Ionicons name={chatStatus === 'active' ? 'chatbubble-outline' : 'mail-outline'} size={20} color={brand} />
        </TouchableOpacity>
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
    gap: 12,
    alignItems: 'center',
  },
  header: {
    position: 'relative',
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  verifiedBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'white',
  },
  info: {
    flex: 1,
    gap: 6,
  },
  nameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  name: {
    fontSize: 16,
    fontWeight: '600',
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  position: {
    fontSize: 14,
  },
  secondaryContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: -2,
  },
  secondaryBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  secondaryText: {
    fontSize: 11,
    fontWeight: '500',
  },
  meta: {
    flexDirection: 'row',
    gap: 12,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 12,
  },
  stats: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 4,
  },
  statBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  statLabel: {
    fontSize: 12,
  },
  contactButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
