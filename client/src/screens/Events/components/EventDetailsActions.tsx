import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface EventDetailsActionsProps {
  isRegistered: boolean;
  onRegisterToggle: () => void;
  isLoading?: boolean;
  disabled?: boolean;
  label?: string;
}

export function EventDetailsActions({
  isRegistered,
  onRegisterToggle,
  isLoading = false,
  disabled = false,
  label,
}: EventDetailsActionsProps) {
  const card = useThemeColor({}, 'card');
  const brand = useThemeColor({}, 'brand');
  const success = useThemeColor({}, 'success');
  const border = useThemeColor({}, 'border');
  const mutedForeground = useThemeColor({}, 'mutedForeground');

  const buttonLabel = label ?? (isRegistered ? 'Cancel Registration' : 'Register Now');
  const buttonColor = disabled ? mutedForeground : isRegistered ? success : brand;

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={[styles.registerButton, { backgroundColor: buttonColor, opacity: isLoading ? 0.8 : 1 }]}
        onPress={onRegisterToggle}
        disabled={disabled || isLoading}
        activeOpacity={0.8}
      >
        <Ionicons name={isRegistered ? 'checkmark-circle' : 'add-circle'} size={20} color="white" />
        <Text style={styles.registerText}>{isLoading ? 'Please wait...' : buttonLabel}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={[styles.iconButton, { backgroundColor: card, borderColor: border }]} activeOpacity={0.8}>
        <Ionicons name="share-outline" size={20} color={brand} />
      </TouchableOpacity>

      <TouchableOpacity style={[styles.iconButton, { backgroundColor: card, borderColor: border }]} activeOpacity={0.8}>
        <Ionicons name="bookmark-outline" size={20} color={brand} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 24,
    gap: 12,
  },
  registerButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
  },
  registerText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
