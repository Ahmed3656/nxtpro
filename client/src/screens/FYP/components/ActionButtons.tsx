import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

export function ActionButtons() {
  const brand = useThemeColor({}, 'brand');
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');

  const handleContact = () => {
    // Handle contact
  };

  const handleBookmark = () => {
    // Handle bookmark
  };

  const handleShare = () => {
    // Handle share
  };

  return (
    <View style={styles.actions}>
      <TouchableOpacity
        style={[styles.primaryAction, { backgroundColor: brand }]}
        onPress={handleContact}
        activeOpacity={0.8}
      >
        <Ionicons name="mail" size={20} color="white" />
        <Text style={styles.primaryActionText}>Contact</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.secondaryAction, { backgroundColor: card, borderColor: border }]}
        onPress={handleBookmark}
        activeOpacity={0.8}
      >
        <Ionicons name="bookmark-outline" size={20} color={brand} />
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.secondaryAction, { backgroundColor: card, borderColor: border }]}
        onPress={handleShare}
        activeOpacity={0.8}
      >
        <Ionicons name="share-outline" size={20} color={brand} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 24,
    gap: 12,
  },
  primaryAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
  },
  primaryActionText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryAction: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
