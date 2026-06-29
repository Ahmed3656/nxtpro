import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

export type VerificationLevel = 'none' | 'basic' | 'advanced';

/** Blue = basic (basic_verified_at). Gold = advanced (club + performance verified). */
export function getVerificationFromProfile(profile: {
  basic_verified_at: string | null;
  club_verified_at: string | null;
  performance_verified_at: string | null;
}): VerificationLevel {
  const hasBasic = !!profile.basic_verified_at;
  const hasAdvanced = !!(profile.club_verified_at || profile.performance_verified_at);
  if (hasAdvanced) return 'advanced';
  if (hasBasic) return 'basic';
  return 'none';
}

interface VerificationBadgeProps {
  level: VerificationLevel;
  size?: number;
}

export function VerificationBadge({ level, size = 24 }: VerificationBadgeProps) {
  const card = useThemeColor({}, 'card');

  if (level === 'none') return null;

  const color = level === 'advanced' ? '#FFD700' : '#3b82f6';

  return (
    <View style={[styles.badge, { backgroundColor: card }]}>
      <Ionicons name="checkmark-circle" size={size} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: 16,
    padding: 2,
  },
});
