import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { PlayerProfile } from '@/types';

import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface ProfileHeaderProps {
  player: PlayerProfile;
}

export function ProfileHeader({ player }: ProfileHeaderProps) {
  const brand = useThemeColor({}, 'brand');
  const accent = useThemeColor({}, 'accent');
  const muted = useThemeColor({}, 'muted');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const card = useThemeColor({}, 'card');

  return (
    <LinearGradient colors={[brand, accent]} style={styles.header}>
      <View style={styles.headerContent}>
        <View style={[styles.avatar, { backgroundColor: muted }]}>
          {player.profile_picture_url ? (
            <Image source={{ uri: player.profile_picture_url }} style={styles.avatarImage} />
          ) : (
            <Ionicons name="person" size={64} color={mutedForeground} />
          )}
        </View>
        {player.is_verified && (
          <View style={[styles.verifiedBadge, { backgroundColor: card }]}>
            <Ionicons name="checkmark-circle" size={24} color={brand} />
          </View>
        )}
      </View>
      <Text style={styles.playerName}>{player.full_name}</Text>
      <Text style={styles.playerPosition}>{player.position}</Text>
      <View style={styles.playerMeta}>
        <View style={styles.metaItem}>
          <Ionicons name="location" size={14} color="rgba(255,255,255,0.9)" />
          <Text style={styles.metaText}>
            {player.city}, {player.country}
          </Text>
        </View>
        <View style={styles.metaItem}>
          <Ionicons name="business" size={14} color="rgba(255,255,255,0.9)" />
          <Text style={styles.metaText}>{player.club_name}</Text>
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingTop: 60,
    paddingBottom: 32,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  headerContent: {
    position: 'relative',
    marginBottom: 16,
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: 'white',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 60,
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    borderRadius: 16,
    padding: 2,
  },
  playerName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 4,
  },
  playerPosition: {
    fontSize: 18,
    color: 'rgba(255,255,255,0.9)',
    marginBottom: 12,
  },
  playerMeta: {
    flexDirection: 'row',
    gap: 16,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.9)',
  },
});
