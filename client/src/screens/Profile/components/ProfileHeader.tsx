import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { PlayerProfile } from '@/types';

import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';

import { useThemeColor } from '@/hooks/useThemeColor';

import { getVerificationFromProfile, VerificationBadge } from './VerificationBadge';

interface ProfileHeaderProps {
  player?: PlayerProfile;
  name?: string;
  subtitle?: string | null;
  avatarUrl?: string | null;
  metaItems?: { icon: keyof typeof Ionicons.glyphMap; text?: string | null }[];
  verificationBadge?: React.ReactNode;
  isOwnProfile?: boolean;
  isAvatarUploading?: boolean;
  onAvatarPress?: () => void;
  onBackPress?: () => void;
}

export function ProfileHeader({
  player,
  name,
  subtitle,
  avatarUrl,
  metaItems,
  verificationBadge,
  isOwnProfile = false,
  isAvatarUploading = false,
  onAvatarPress,
  onBackPress,
}: ProfileHeaderProps) {
  const brand = useThemeColor({}, 'brand');
  const accent = useThemeColor({}, 'accent');
  const muted = useThemeColor({}, 'muted');
  const mutedForeground = useThemeColor({}, 'mutedForeground');

  const displayName = name ?? player?.full_name ?? '';
  const displaySubtitle = subtitle ?? player?.position ?? '';
  const displayAvatarUrl = avatarUrl ?? player?.profile_picture_url ?? null;
  const defaultMetaItems = player
    ? [
        {
          icon: 'location' as const,
          text: [player.city, player.country].filter(Boolean).join(', '),
        },
        {
          icon: 'business' as const,
          text: player.club_name,
        },
      ]
    : [];
  const visibleMetaItems = (metaItems ?? defaultMetaItems).filter((item) => item.text);
  const verificationLevel = player ? getVerificationFromProfile(player) : 'none';
  const resolvedVerificationBadge =
    verificationBadge ?? (verificationLevel !== 'none' ? <VerificationBadge level={verificationLevel} size={24} /> : null);

  return (
    <LinearGradient colors={[brand, accent]} style={styles.header}>
      {onBackPress ? (
        <TouchableOpacity style={styles.backButton} onPress={onBackPress} activeOpacity={0.75}>
          <Ionicons name="chevron-back" size={26} color="white" />
        </TouchableOpacity>
      ) : null}
      <View style={styles.headerContent}>
        <TouchableOpacity
          style={[styles.avatar, { backgroundColor: muted }]}
          activeOpacity={isOwnProfile ? 0.82 : 1}
          disabled={!isOwnProfile || isAvatarUploading}
          onPress={onAvatarPress}
        >
          {displayAvatarUrl ? (
            <Image source={{ uri: displayAvatarUrl }} style={styles.avatarImage} contentFit="cover" cachePolicy="memory-disk" />
          ) : (
            <Ionicons name="person" size={64} color={mutedForeground} />
          )}
          {isAvatarUploading ? (
            <View style={styles.uploadOverlay}>
              <ActivityIndicator color="white" />
            </View>
          ) : null}
        </TouchableOpacity>
        {resolvedVerificationBadge ? <View style={styles.verifiedBadge}>{resolvedVerificationBadge}</View> : null}
        {isOwnProfile ? (
          <View style={[styles.editBadge, { backgroundColor: brand }]}>
            <Ionicons name="camera" size={16} color="white" />
          </View>
        ) : null}
      </View>
      <Text style={styles.playerName} numberOfLines={2}>
        {displayName}
      </Text>
      {displaySubtitle ? (
        <Text style={styles.playerPosition} numberOfLines={2}>
          {displaySubtitle}
        </Text>
      ) : null}
      {visibleMetaItems.length > 0 ? (
        <View style={styles.playerMeta}>
          {visibleMetaItems.map((item) => (
            <View key={`${item.icon}-${item.text}`} style={styles.metaItem}>
              <Ionicons name={item.icon} size={14} color="rgba(255,255,255,0.9)" />
              <Text style={styles.metaText} numberOfLines={1}>
                {item.text}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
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
  backButton: {
    position: 'absolute',
    top: 54,
    left: 16,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(0,0,0,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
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
  uploadOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.38)',
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
  },
  editBadge: {
    position: 'absolute',
    bottom: 2,
    left: 2,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'white',
  },
  playerName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 4,
    textAlign: 'center',
  },
  playerPosition: {
    fontSize: 18,
    color: 'rgba(255,255,255,0.9)',
    marginBottom: 12,
    textAlign: 'center',
  },
  playerMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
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
