import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { UserRole } from '@/types';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface RoleSelectorProps {
  onSelectRole: (role: UserRole) => void;
}

export function RoleSelector({ onSelectRole }: RoleSelectorProps) {
  const textColor = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const card = useThemeColor({}, 'card');
  const brand = useThemeColor({}, 'brand');
  const border = useThemeColor({}, 'border');

  const roles = [
    {
      role: 'player' as UserRole,
      icon: 'football' as const,
      title: 'Player',
      description: 'Showcase your skills, get discovered by scouts and clubs',
      features: ['Create player profile', 'Upload highlights', 'Connect with scouts', 'Track statistics'],
    },
    {
      role: 'scout' as UserRole,
      icon: 'search' as const,
      title: 'Scout',
      description: 'Discover talented players and build your network',
      features: ['Browse player profiles', 'Save favorites', 'Contact players', 'Manage notes'],
    },
  ];

  return (
    <View style={styles.container}>
      {roles.map((roleData) => (
        <TouchableOpacity
          key={roleData.role}
          style={[styles.roleCard, { backgroundColor: card, borderColor: border }]}
          onPress={() => onSelectRole(roleData.role)}
          activeOpacity={0.7}
        >
          <View style={[styles.iconContainer, { backgroundColor: `${brand}15` }]}>
            <Ionicons name={roleData.icon} size={32} color={brand} />
          </View>

          <Text style={[styles.roleTitle, { color: textColor }]}>{roleData.title}</Text>
          <Text style={[styles.roleDescription, { color: textSecondary }]}>{roleData.description}</Text>

          <View style={styles.features}>
            {roleData.features.map((feature, index) => (
              <View key={index} style={styles.featureRow}>
                <Ionicons name="checkmark-circle" size={16} color={brand} />
                <Text style={[styles.featureText, { color: textSecondary }]}>{feature}</Text>
              </View>
            ))}
          </View>

          <View style={[styles.arrow, { backgroundColor: brand }]}>
            <Ionicons name="arrow-forward" size={20} color="white" />
          </View>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },
  roleCard: {
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    position: 'relative',
  },
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  roleTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  roleDescription: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 20,
  },
  features: {
    gap: 12,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  featureText: {
    fontSize: 14,
    flex: 1,
  },
  arrow: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
