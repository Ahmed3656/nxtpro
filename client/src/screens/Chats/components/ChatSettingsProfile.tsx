import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, useColorScheme, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { Colors } from '@/constants';

interface ChatSettingsProfileProps {
  name: string;
  position: string;
  avatar?: string;
  disabled?: boolean;
  onViewProfile: () => void;
}

export function ChatSettingsProfile({ name, position, avatar, disabled, onViewProfile }: ChatSettingsProfileProps) {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? 'light'];

  return (
    <View style={[styles.container, { backgroundColor: theme.card }]}>
      <View style={styles.profileContent}>
        <View style={[styles.avatar, { backgroundColor: theme.brand }]}>
          {avatar ? (
            <Image source={{ uri: avatar }} style={styles.avatarImage} resizeMode="cover" />
          ) : (
            <Text style={[styles.avatarText, { color: theme.brandForeground }]}>{name.charAt(0).toUpperCase()}</Text>
          )}
        </View>

        <View style={styles.info}>
          <Text style={[styles.name, { color: theme.text }]}>{name}</Text>
          <Text style={[styles.position, { color: theme.mutedForeground }]}>{position}</Text>
        </View>
      </View>

      <TouchableOpacity
        style={[styles.viewProfileButton, { backgroundColor: theme.brand }, disabled && styles.disabledButton]}
        onPress={onViewProfile}
        activeOpacity={0.8}
        disabled={disabled}
      >
        <Ionicons name="person-outline" size={18} color={theme.brandForeground} />
        <Text style={[styles.viewProfileText, { color: theme.brandForeground }]}>View Profile</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  profileContent: {
    alignItems: 'center',
    marginBottom: 20,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontSize: 32,
    fontWeight: '600',
  },
  info: {
    alignItems: 'center',
  },
  name: {
    fontSize: 22,
    fontWeight: '600',
    marginBottom: 4,
  },
  position: {
    fontSize: 15,
  },
  viewProfileButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
  },
  viewProfileText: {
    fontSize: 15,
    fontWeight: '600',
  },
  disabledButton: {
    opacity: 0.6,
  },
});
