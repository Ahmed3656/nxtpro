import React from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, useColorScheme, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { Colors } from '@/constants';

interface ChatSettingsOptionsProps {
  isMuted: boolean;
  isSavingMute?: boolean;
  isLoadingMedia?: boolean;
  onMuteNotifications: (muted: boolean) => void;
  onMediaAndFiles: () => void;
}

export function ChatSettingsOptions({
  isMuted,
  isSavingMute,
  isLoadingMedia,
  onMuteNotifications,
  onMediaAndFiles,
}: ChatSettingsOptionsProps) {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? 'light'];

  const handleToggleMute = () => {
    onMuteNotifications(!isMuted);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.card }]}>
      <View style={styles.section}>
        <View style={[styles.optionRow, { borderBottomColor: theme.border }]}>
          <View style={styles.optionLeft}>
            <View style={[styles.iconContainer, { backgroundColor: theme.muted }]}>
              <Ionicons
                name={isMuted ? 'notifications-off-outline' : 'notifications-outline'}
                size={20}
                color={theme.text}
              />
            </View>
            <Text style={[styles.optionText, { color: theme.text }]}>Mute Notifications</Text>
          </View>
          <Switch
            value={isMuted}
            onValueChange={handleToggleMute}
            disabled={isSavingMute}
            trackColor={{ false: theme.muted, true: theme.brand }}
            thumbColor={theme.card}
          />
        </View>

        <TouchableOpacity
          style={[styles.optionRow, isLoadingMedia && styles.disabledRow]}
          onPress={onMediaAndFiles}
          activeOpacity={0.7}
          disabled={isLoadingMedia}
        >
          <View style={styles.optionLeft}>
            <View style={[styles.iconContainer, { backgroundColor: theme.muted }]}>
              <Ionicons name="images-outline" size={20} color={theme.text} />
            </View>
            <Text style={[styles.optionText, { color: theme.text }]}>
              {isLoadingMedia ? 'Loading Media...' : 'Media & Files'}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={theme.mutedForeground} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  section: {
    paddingHorizontal: 16,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  optionText: {
    fontSize: 16,
  },
  disabledRow: {
    opacity: 0.65,
  },
});
