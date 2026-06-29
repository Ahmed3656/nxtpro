import React from 'react';
import { StyleSheet, Text, TouchableOpacity, useColorScheme, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { Colors } from '@/constants';

interface ChatSettingsDangerProps {
  loadingAction?: 'clear' | 'block' | 'report' | null;
  onClearChat: () => void;
  onBlockUser: () => void;
  onReportUser: () => void;
}

export function ChatSettingsDanger({
  loadingAction,
  onClearChat,
  onBlockUser,
  onReportUser,
}: ChatSettingsDangerProps) {
  const colorScheme = useColorScheme();
  const theme = Colors[colorScheme ?? 'light'];
  const disabled = Boolean(loadingAction);

  return (
    <View style={[styles.container, { backgroundColor: theme.card }]}>
      <View style={styles.section}>
        <TouchableOpacity
          style={[styles.dangerRow, { borderBottomColor: theme.border }]}
          onPress={onClearChat}
          activeOpacity={0.7}
          disabled={disabled}
        >
          <View style={styles.dangerLeft}>
            <View style={[styles.iconContainer, { backgroundColor: theme.muted }]}>
              <Ionicons name="trash-outline" size={20} color={theme.text} />
            </View>
            <Text style={[styles.dangerText, { color: theme.text }]}>
              {loadingAction === 'clear' ? 'Clearing Chat...' : 'Clear Chat'}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.dangerRow, { borderBottomColor: theme.border }]}
          onPress={onBlockUser}
          activeOpacity={0.7}
          disabled={disabled}
        >
          <View style={styles.dangerLeft}>
            <View style={[styles.iconContainer, { backgroundColor: theme.muted }]}>
              <Ionicons name="ban-outline" size={20} color={theme.destructive} />
            </View>
            <Text style={[styles.dangerText, { color: theme.destructive }]}>
              {loadingAction === 'block' ? 'Blocking User...' : 'Block User'}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={styles.dangerRow} onPress={onReportUser} activeOpacity={0.7} disabled={disabled}>
          <View style={styles.dangerLeft}>
            <View style={[styles.iconContainer, { backgroundColor: theme.muted }]}>
              <Ionicons name="flag-outline" size={20} color={theme.destructive} />
            </View>
            <Text style={[styles.dangerText, { color: theme.destructive }]}>
              {loadingAction === 'report' ? 'Reporting User...' : 'Report User'}
            </Text>
          </View>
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
  dangerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  dangerLeft: {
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
  dangerText: {
    fontSize: 16,
  },
});
